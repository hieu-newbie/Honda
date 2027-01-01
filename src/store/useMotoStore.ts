import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActiveTab,
  CoolingType,
  CustomVehicleInput,
  FuelGradeKey,
  FuelLog,
  FuelPriceSyncStatus,
  FuelPriceTable,
  FuelRegion,
  FuelTimeRange,
  MaintenanceLog,
  MaintenanceSchedule,
  ThemeMode,
  Vehicle,
  VehicleDbSpec,
  VehicleType,
} from '../types/motodash';
import type { MotoDashBackupData } from '../utils/backup';
import { createSampleDataset } from '../data/sampleData';
import {
  buildDefaultSchedules,
  findVehicleSpecById,
  instantiateSchedulesFromTemplates,
} from '../data/vehiclesDb';
import {
  FALLBACK_FUEL_PRICES,
  getOverrideKey,
  isFuelPriceCacheStale,
} from '../utils/fuelPricing';
import {
  clearAllReceiptImages,
  deleteReceiptImage,
  deleteReceiptImagesByVehicle,
} from '../lib/imageDb';
import {
  clearAllChatHistories,
  clearVehicleChatHistory,
} from '../lib/aiClient';

interface VehicleOverrides {
  name?: string;
  plateNumber?: string;
  currentOdo?: number;
}

interface VehicleManualSpecPatch {
  name: string;
  brand: string;
  model: string;
  yearVersion: string;
  plateNumber?: string;
  type: VehicleType;
  coolingType: CoolingType;
  currentOdo: number;
  fuelTankLiters: number | null;
  engineOilMl: number | null;
  gearOilMl: number | null;
  oilSpec: string | null;
  fuelConsumptionPer100Km: number | null;
  benchmarkKmPerL: number | null;
}

interface MotoDashState {
  theme: ThemeMode;
  activeTab: ActiveTab;
  fuelTimeRange: FuelTimeRange;
  isSampleData: boolean;
  sampleBannerDismissed: boolean;
  vehicles: Vehicle[];
  activeVehicleId: string;
  fuelLogs: FuelLog[];
  maintenanceLogs: MaintenanceLog[];

  // Real-time Vietnam fuel price cache & overrides
  fuelPrices: FuelPriceTable | null;
  fuelPriceManualOverrides: Partial<Record<`${FuelGradeKey}_${FuelRegion}`, number>>;
  fuelPriceStatus: FuelPriceSyncStatus;
  fuelPriceError: string | null;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setFuelTimeRange: (range: FuelTimeRange) => void;
  dismissSampleBanner: () => void;
  resetToSampleData: () => void;

  // Multi-vehicle management
  setActiveVehicle: (vehicleId: string) => void;
  addDbVehicle: (spec: VehicleDbSpec, overrides?: VehicleOverrides) => string;
  addCustomVehicle: (input: CustomVehicleInput) => string;
  applyDbVehicleToActive: (spec: VehicleDbSpec, overrides?: VehicleOverrides) => void;
  applyCustomVehicleToActive: (input: CustomVehicleInput) => void;
  updateActiveVehicleSpecs: (patch: VehicleManualSpecPatch) => void;
  deleteVehicle: (vehicleId: string) => void;

  // Backup import & wipe for real usage
  importBackupData: (data: MotoDashBackupData) => void;
  wipeAllDataForRealUse: () => void;

  // Fuel price & vehicle fuel preferences
  refreshFuelPrices: (force?: boolean) => Promise<void>;
  setManualFuelPrice: (grade: FuelGradeKey, region: FuelRegion, priceVnd: number) => void;
  clearManualFuelPrice: (grade: FuelGradeKey, region: FuelRegion) => void;
  updateActiveVehicleFuelPrefs: (prefs: {
    defaultFuelGrade?: FuelGradeKey;
    defaultFuelRegion?: FuelRegion;
  }) => void;

  // Fuel Log CRUD
  addFuelLog: (input: Omit<FuelLog, 'id' | 'createdAt'>) => void;
  updateFuelLog: (
    id: string,
    patch: Omit<FuelLog, 'id' | 'vehicleId' | 'createdAt'>
  ) => void;
  deleteFuelLog: (id: string) => void;

  // Maintenance Log CRUD
  addMaintenanceLog: (input: Omit<MaintenanceLog, 'id' | 'createdAt'>) => void;
  updateMaintenanceLog: (
    id: string,
    patch: Omit<MaintenanceLog, 'id' | 'vehicleId' | 'createdAt'>
  ) => void;
  deleteMaintenanceLog: (id: string) => void;

  // Maintenance Schedule CRUD (for active vehicle)
  addMaintenanceSchedule: (schedule: Omit<MaintenanceSchedule, 'id'>) => void;
  updateMaintenanceSchedule: (
    scheduleId: string,
    patch: Partial<Omit<MaintenanceSchedule, 'id'>>
  ) => void;
  toggleMaintenanceSchedule: (scheduleId: string) => void;
  deleteMaintenanceSchedule: (scheduleId: string) => void;
}

const initialSample = createSampleDataset();

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isValidFuelPriceTable(data: unknown): data is FuelPriceTable {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<FuelPriceTable>;
  if (!candidate.items || typeof candidate.items !== 'object') return false;
  const keys: FuelGradeKey[] = ['RON_95_V', 'RON_95_III', 'E5_RON_92_II'];
  return keys.every((k) => {
    const item = candidate.items?.[k];
    return (
      item &&
      typeof item.zone1 === 'number' &&
      item.zone1 > 0 &&
      typeof item.zone2 === 'number' &&
      item.zone2 > 0
    );
  });
}

function computeNextVehicleOdo(options: {
  vehicle: Vehicle;
  fuelLogs: FuelLog[];
  maintenanceLogs: MaintenanceLog[];
  previousLogOdo?: number;
  newLogOdo?: number;
}): number {
  const { vehicle, fuelLogs, maintenanceLogs, previousLogOdo, newLogOdo } = options;
  const vOdos = [
    ...fuelLogs.filter((l) => l.vehicleId === vehicle.id).map((l) => l.odo),
    ...maintenanceLogs.filter((l) => l.vehicleId === vehicle.id).map((l) => l.odo),
  ].filter((o) => Number.isFinite(o) && o >= 0);

  const maxLogOdo = vOdos.length > 0 ? Math.max(...vOdos) : 0;

  // If the deleted/edited log was controlling the top ODO, recalculate cleanly from remaining logs
  if (
    previousLogOdo !== undefined &&
    previousLogOdo >= vehicle.currentOdo &&
    vOdos.length > 0
  ) {
    return maxLogOdo;
  }

  if (newLogOdo !== undefined && newLogOdo > vehicle.currentOdo) {
    return Math.round(newLogOdo);
  }

  return Math.max(vehicle.currentOdo, maxLogOdo);
}

function syncScheduleWithLogs(
  schedules: MaintenanceSchedule[],
  scheduleId: string | null | undefined,
  vehicleMaintLogs: MaintenanceLog[],
  fallback?: { odo: number; date: string }
): MaintenanceSchedule[] {
  if (!scheduleId) return schedules;

  const matching = vehicleMaintLogs
    .filter((l) => l.scheduleId === scheduleId)
    .sort((a, b) => {
      if (b.odo !== a.odo) return b.odo - a.odo;
      return b.date.localeCompare(a.date);
    });

  return schedules.map((sch) => {
    if (sch.id !== scheduleId) return sch;
    if (matching.length > 0) {
      const latest = matching[0];
      return {
        ...sch,
        lastDoneOdo: latest.odo,
        lastDoneDate: latest.date,
      };
    }
    if (fallback) {
      return {
        ...sch,
        lastDoneOdo: fallback.odo,
        lastDoneDate: fallback.date,
      };
    }
    return sch;
  });
}

function createVehicleFromDbSpec(
  spec: VehicleDbSpec,
  overrides?: VehicleOverrides
): Vehicle {
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentOdo =
    overrides?.currentOdo !== undefined && Number.isFinite(overrides.currentOdo)
      ? Math.max(0, Math.round(overrides.currentOdo))
      : 0;

  return {
    id: makeId('veh'),
    dbId: spec.id,
    name: overrides?.name?.trim() || `${spec.brand} ${spec.model}`,
    brand: spec.brand,
    modelGroup: spec.modelGroup,
    model: spec.model,
    yearLabel: spec.yearLabel,
    yearVersion: spec.yearVersion,
    diffTag: spec.diffTag,
    badge: spec.badge ?? null,
    plateNumber: overrides?.plateNumber?.trim() || undefined,
    defaultFuelGrade: 'RON_95_III',
    defaultFuelRegion: 'zone1',
    type: spec.type,
    currentOdo,
    fuelTankLiters: spec.fuelTankLiters,
    engineOilMl: spec.engineOilMl,
    oilSpec: spec.oilSpec,
    gearOilMl: spec.gearOilMl,
    fuelConsumptionPer100Km: spec.fuelConsumptionPer100Km,
    benchmarkKmPerL: spec.benchmarkKmPerL,
    coolingType: spec.coolingType,
    sourceUrl: spec.sourceUrl,
    manualUrl: spec.manualUrl ?? null,
    verifiedDate: spec.verifiedDate,
    specNotes: spec.specNotes ?? null,
    schedules: instantiateSchedulesFromTemplates(
      spec.defaultSchedules,
      currentOdo,
      todayIso
    ),
    createdAt: new Date().toISOString(),
  };
}

function createVehicleFromCustomInput(input: CustomVehicleInput): Vehicle {
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentOdo = Math.max(0, Math.round(input.currentOdo));
  const templates = buildDefaultSchedules({
    type: input.type,
    coolingType: input.coolingType,
    engineOilMl: input.engineOilMl,
    oilSpec: input.oilSpec,
    gearOilMl: input.type === 'scooter' ? input.gearOilMl : null,
  });

  return {
    id: makeId('veh'),
    dbId: null,
    name: input.name.trim() || `${input.brand} ${input.model}`.trim() || 'Xe của tôi',
    brand: input.brand.trim() || 'Tự nhập',
    modelGroup: input.model.trim() || 'Xe khác',
    model: input.model.trim() || input.name.trim() || 'Xe khác',
    yearLabel: input.yearVersion.trim() || undefined,
    yearVersion: input.yearVersion.trim() || 'Tự nhập thông số',
    diffTag: null,
    badge: null,
    plateNumber: input.plateNumber?.trim() || undefined,
    defaultFuelGrade: 'RON_95_III',
    defaultFuelRegion: 'zone1',
    type: input.type,
    currentOdo,
    fuelTankLiters: input.fuelTankLiters,
    engineOilMl: input.engineOilMl,
    oilSpec: input.oilSpec?.trim() || null,
    gearOilMl: input.type === 'scooter' ? input.gearOilMl : null,
    fuelConsumptionPer100Km: input.fuelConsumptionPer100Km,
    benchmarkKmPerL: input.benchmarkKmPerL,
    coolingType: input.coolingType,
    sourceUrl: null,
    manualUrl: null,
    verifiedDate: null,
    specNotes: 'Thông số do người dùng tự nhập thủ công.',
    schedules: instantiateSchedulesFromTemplates(templates, currentOdo, todayIso),
    createdAt: new Date().toISOString(),
  };
}

export const useMotoStore = create<MotoDashState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      activeTab: 'dashboard',
      fuelTimeRange: 'month',
      isSampleData: true,
      sampleBannerDismissed: false,
      vehicles: initialSample.vehicles,
      activeVehicleId: initialSample.activeVehicleId,
      fuelLogs: initialSample.fuelLogs,
      maintenanceLogs: initialSample.maintenanceLogs,

      fuelPrices: null,
      fuelPriceManualOverrides: {},
      fuelPriceStatus: 'idle',
      fuelPriceError: null,

      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setActiveTab: (activeTab) => set({ activeTab }),
      setFuelTimeRange: (fuelTimeRange) => set({ fuelTimeRange }),
      dismissSampleBanner: () => set({ sampleBannerDismissed: true }),
      resetToSampleData: () => {
        void clearAllReceiptImages();
        const fresh = createSampleDataset();
        set({
          vehicles: fresh.vehicles,
          activeVehicleId: fresh.activeVehicleId,
          fuelLogs: fresh.fuelLogs,
          maintenanceLogs: fresh.maintenanceLogs,
          isSampleData: true,
          sampleBannerDismissed: false,
        });
      },

      setActiveVehicle: (vehicleId) =>
        set((state) => {
          if (!state.vehicles.some((v) => v.id === vehicleId)) return state;
          return { activeVehicleId: vehicleId };
        }),

      addDbVehicle: (spec, overrides) => {
        const newVehicle = createVehicleFromDbSpec(spec, overrides);
        set((state) => ({
          vehicles: [...state.vehicles, newVehicle],
          activeVehicleId: newVehicle.id,
          isSampleData: false,
        }));
        return newVehicle.id;
      },

      addCustomVehicle: (input) => {
        const newVehicle = createVehicleFromCustomInput(input);
        set((state) => ({
          vehicles: [...state.vehicles, newVehicle],
          activeVehicleId: newVehicle.id,
          isSampleData: false,
        }));
        return newVehicle.id;
      },

      applyDbVehicleToActive: (spec, overrides) =>
        set((state) => {
          const todayIso = new Date().toISOString().slice(0, 10);
          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== state.activeVehicleId) return v;
            const nextOdo =
              overrides?.currentOdo !== undefined && Number.isFinite(overrides.currentOdo)
                ? Math.max(0, Math.round(overrides.currentOdo))
                : v.currentOdo;
            const nextName = overrides?.name?.trim() || `${spec.brand} ${spec.model}`;
            const nextPlate =
              overrides?.plateNumber !== undefined ? overrides.plateNumber.trim() : v.plateNumber;

            const existingById = new Map(v.schedules.map((s) => [s.id, s]));
            const isSameArchitecture =
              v.type === spec.type && v.coolingType === spec.coolingType;

            const nextSchedules = instantiateSchedulesFromTemplates(
              spec.defaultSchedules,
              nextOdo,
              todayIso
            ).map((tplSchedule) => {
              const prev = existingById.get(tplSchedule.id);
              if (prev && isSameArchitecture && prev.lastDoneOdo <= nextOdo) {
                return {
                  ...tplSchedule,
                  lastDoneOdo: prev.lastDoneOdo,
                  lastDoneDate: prev.lastDoneDate,
                  enabled: prev.enabled,
                };
              }
              return tplSchedule;
            });

            return {
              ...v,
              dbId: spec.id,
              name: nextName,
              brand: spec.brand,
              modelGroup: spec.modelGroup,
              model: spec.model,
              yearLabel: spec.yearLabel,
              yearVersion: spec.yearVersion,
              diffTag: spec.diffTag,
              badge: spec.badge ?? null,
              plateNumber: nextPlate || undefined,
              defaultFuelGrade: v.defaultFuelGrade ?? 'RON_95_III',
              defaultFuelRegion: v.defaultFuelRegion ?? 'zone1',
              type: spec.type,
              currentOdo: nextOdo,
              fuelTankLiters: spec.fuelTankLiters,
              engineOilMl: spec.engineOilMl,
              oilSpec: spec.oilSpec,
              gearOilMl: spec.gearOilMl,
              fuelConsumptionPer100Km: spec.fuelConsumptionPer100Km,
              benchmarkKmPerL: spec.benchmarkKmPerL,
              coolingType: spec.coolingType,
              sourceUrl: spec.sourceUrl,
              manualUrl: spec.manualUrl ?? null,
              verifiedDate: spec.verifiedDate,
              specNotes: spec.specNotes ?? null,
              schedules: nextSchedules,
            };
          });

          return {
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      applyCustomVehicleToActive: (input) =>
        set((state) => {
          const todayIso = new Date().toISOString().slice(0, 10);
          const templates = buildDefaultSchedules({
            type: input.type,
            coolingType: input.coolingType,
            engineOilMl: input.engineOilMl,
            oilSpec: input.oilSpec,
            gearOilMl: input.type === 'scooter' ? input.gearOilMl : null,
          });

          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== state.activeVehicleId) return v;
            const nextOdo = Math.max(0, Math.round(input.currentOdo));
            return {
              ...v,
              dbId: null,
              name: input.name.trim() || `${input.brand} ${input.model}`.trim() || 'Xe của tôi',
              brand: input.brand.trim() || 'Tự nhập',
              modelGroup: input.model.trim() || 'Xe khác',
              model: input.model.trim() || input.name.trim() || 'Xe khác',
              yearLabel: input.yearVersion.trim() || undefined,
              yearVersion: input.yearVersion.trim() || 'Tự nhập thông số',
              diffTag: null,
              badge: null,
              plateNumber: input.plateNumber?.trim() || undefined,
              defaultFuelGrade: v.defaultFuelGrade ?? 'RON_95_III',
              defaultFuelRegion: v.defaultFuelRegion ?? 'zone1',
              type: input.type,
              currentOdo: nextOdo,
              fuelTankLiters: input.fuelTankLiters,
              engineOilMl: input.engineOilMl,
              oilSpec: input.oilSpec?.trim() || null,
              gearOilMl: input.type === 'scooter' ? input.gearOilMl : null,
              fuelConsumptionPer100Km: input.fuelConsumptionPer100Km,
              benchmarkKmPerL: input.benchmarkKmPerL,
              coolingType: input.coolingType,
              sourceUrl: null,
              manualUrl: null,
              verifiedDate: null,
              specNotes: 'Thông số do người dùng tự nhập thủ công.',
              schedules: instantiateSchedulesFromTemplates(templates, nextOdo, todayIso),
            };
          });

          return {
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      updateActiveVehicleSpecs: (patch) =>
        set((state) => {
          const todayIso = new Date().toISOString().slice(0, 10);
          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== state.activeVehicleId) return v;

            const nextOdo = Math.max(0, Math.round(patch.currentOdo));
            const architectureChanged =
              v.type !== patch.type || v.coolingType !== patch.coolingType;

            const nextSchedules = architectureChanged
              ? instantiateSchedulesFromTemplates(
                  buildDefaultSchedules({
                    type: patch.type,
                    coolingType: patch.coolingType,
                    engineOilMl: patch.engineOilMl,
                    oilSpec: patch.oilSpec,
                    gearOilMl: patch.type === 'scooter' ? patch.gearOilMl : null,
                  }),
                  nextOdo,
                  todayIso
                )
              : v.schedules;

            return {
              ...v,
              name: patch.name.trim() || v.name,
              brand: patch.brand.trim() || v.brand,
              model: patch.model.trim() || v.model,
              yearVersion: patch.yearVersion.trim() || v.yearVersion,
              plateNumber: patch.plateNumber?.trim() || undefined,
              type: patch.type,
              coolingType: patch.coolingType,
              currentOdo: nextOdo,
              fuelTankLiters: patch.fuelTankLiters,
              engineOilMl: patch.engineOilMl,
              gearOilMl: patch.type === 'scooter' ? patch.gearOilMl : null,
              oilSpec: patch.oilSpec?.trim() || null,
              fuelConsumptionPer100Km: patch.fuelConsumptionPer100Km,
              benchmarkKmPerL: patch.benchmarkKmPerL,
              schedules: nextSchedules,
            };
          });

          return {
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      importBackupData: (data) =>
        set((state) => ({
          theme: data.theme ?? state.theme,
          vehicles: data.vehicles,
          activeVehicleId: data.activeVehicleId,
          fuelLogs: data.fuelLogs,
          maintenanceLogs: data.maintenanceLogs,
          fuelPrices: data.fuelPrices ?? state.fuelPrices,
          fuelPriceManualOverrides:
            data.fuelPriceManualOverrides ?? state.fuelPriceManualOverrides,
          isSampleData: false,
          sampleBannerDismissed: true,
        })),

      wipeAllDataForRealUse: () => {
        void clearAllReceiptImages();
        clearAllChatHistories();
        set(() => {
          const todayIso = new Date().toISOString().slice(0, 10);
          const starterVehicle: Vehicle = {
            id: makeId('veh'),
            dbId: null,
            name: 'Xe của tôi',
            brand: 'Chưa chọn',
            modelGroup: 'Xe của tôi',
            model: 'Chưa chọn dòng xe',
            yearVersion: 'Hãy chọn dòng xe chính hãng',
            diffTag: null,
            badge: null,
            defaultFuelGrade: 'RON_95_III',
            defaultFuelRegion: 'zone1',
            type: 'scooter',
            currentOdo: 0,
            fuelTankLiters: null,
            engineOilMl: null,
            oilSpec: null,
            gearOilMl: null,
            fuelConsumptionPer100Km: null,
            benchmarkKmPerL: null,
            coolingType: 'air',
            sourceUrl: null,
            manualUrl: null,
            verifiedDate: null,
            specNotes: 'Nhấn "Đổi dòng xe" để nạp tự động thông số & lịch bảo dưỡng chính hãng.',
            schedules: instantiateSchedulesFromTemplates(
              buildDefaultSchedules({
                type: 'scooter',
                coolingType: 'air',
                engineOilMl: null,
                oilSpec: null,
                gearOilMl: null,
              }),
              0,
              todayIso
            ),
            createdAt: new Date().toISOString(),
          };

          return {
            vehicles: [starterVehicle],
            activeVehicleId: starterVehicle.id,
            fuelLogs: [],
            maintenanceLogs: [],
            isSampleData: false,
            sampleBannerDismissed: true,
          };
        });
      },

      deleteVehicle: (vehicleId) =>
        set((state) => {
          if (state.vehicles.length <= 1) return state;
          void deleteReceiptImagesByVehicle(vehicleId);
          clearVehicleChatHistory(vehicleId);
          const remainingVehicles = state.vehicles.filter((v) => v.id !== vehicleId);
          const nextActiveId =
            state.activeVehicleId === vehicleId
              ? remainingVehicles[0].id
              : state.activeVehicleId;

          return {
            vehicles: remainingVehicles,
            activeVehicleId: nextActiveId,
            fuelLogs: state.fuelLogs.filter((l) => l.vehicleId !== vehicleId),
            maintenanceLogs: state.maintenanceLogs.filter(
              (l) => l.vehicleId !== vehicleId
            ),
            isSampleData: false,
          };
        }),

      refreshFuelPrices: async (force = false) => {
        const state = get();
        if (state.fuelPriceStatus === 'loading') return;

        // Treat built-in reference fallback (missing sourceTier) as stale when online so live prices load automatically
        const hasSyncedLiveTable = Boolean(state.fuelPrices?.sourceTier);
        if (
          !force &&
          hasSyncedLiveTable &&
          state.fuelPrices &&
          !isFuelPriceCacheStale(state.fuelPrices)
        ) {
          if (state.fuelPriceStatus === 'idle') {
            set({ fuelPriceStatus: 'cached', fuelPriceError: null });
          }
          return;
        }

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          set({
            fuelPrices: state.fuelPrices ?? FALLBACK_FUEL_PRICES,
            fuelPriceStatus: 'offline_fallback',
            fuelPriceError: 'Thiết bị đang ngoại tuyến — đang dùng giá lưu gần nhất.',
          });
          return;
        }

        set({ fuelPriceStatus: 'loading', fuelPriceError: null });

        try {
          const endpoint = force
            ? `/api/fuel-price?refresh=${Date.now()}`
            : '/api/fuel-price';
          const res = await fetch(endpoint, {
            method: 'GET',
            cache: force ? 'no-store' : 'default',
            headers: { Accept: 'application/json' },
          });

          if (!res.ok) {
            let serverDetail = '';
            try {
              const errJson = (await res.json()) as { error?: string };
              if (typeof errJson?.error === 'string' && errJson.error.trim()) {
                serverDetail = ` — ${errJson.error.trim()}`;
              }
            } catch {
              // ignore non-JSON error body
            }
            throw new Error(
              `Không thể kết nối máy chủ giá xăng (HTTP ${res.status})${serverDetail}`
            );
          }

          const payload: unknown = await res.json();
          if (!isValidFuelPriceTable(payload)) {
            throw new Error('Dữ liệu bảng giá trả về không đúng định dạng.');
          }

          set({
            fuelPrices: payload,
            fuelPriceStatus: 'live',
            fuelPriceError: null,
          });
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Không thể cập nhật giá xăng lúc này.';
          console.warn('[MotoDash] Cập nhật giá xăng thất bại:', message);
          set((prev) => ({
            fuelPrices: prev.fuelPrices ?? FALLBACK_FUEL_PRICES,
            fuelPriceStatus: 'offline_fallback',
            fuelPriceError: message,
          }));
        }
      },

      setManualFuelPrice: (grade, region, priceVnd) =>
        set((state) => {
          if (!Number.isFinite(priceVnd) || priceVnd <= 0) return state;
          const key = getOverrideKey(grade, region);
          return {
            fuelPriceManualOverrides: {
              ...state.fuelPriceManualOverrides,
              [key]: Math.round(priceVnd),
            },
          };
        }),

      clearManualFuelPrice: (grade, region) =>
        set((state) => {
          const key = getOverrideKey(grade, region);
          const next = { ...state.fuelPriceManualOverrides };
          delete next[key];
          return { fuelPriceManualOverrides: next };
        }),

      updateActiveVehicleFuelPrefs: (prefs) =>
        set((state) => ({
          vehicles: state.vehicles.map((v) =>
            v.id === state.activeVehicleId
              ? {
                  ...v,
                  defaultFuelGrade: prefs.defaultFuelGrade ?? v.defaultFuelGrade ?? 'RON_95_III',
                  defaultFuelRegion: prefs.defaultFuelRegion ?? v.defaultFuelRegion ?? 'zone1',
                }
              : v
          ),
        })),

      // ======================== FUEL LOG CRUD ========================
      addFuelLog: (input) =>
        set((state) => {
          const newLog: FuelLog = {
            ...input,
            id: makeId('fuel'),
            createdAt: new Date().toISOString(),
          };
          const nextFuelLogs = [...state.fuelLogs, newLog];
          const updatedVehicles = state.vehicles.map((v) =>
            v.id === input.vehicleId
              ? {
                  ...v,
                  currentOdo: computeNextVehicleOdo({
                    vehicle: v,
                    fuelLogs: nextFuelLogs,
                    maintenanceLogs: state.maintenanceLogs,
                    newLogOdo: input.odo,
                  }),
                }
              : v
          );
          return {
            fuelLogs: nextFuelLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      updateFuelLog: (id, patch) =>
        set((state) => {
          const existing = state.fuelLogs.find((l) => l.id === id);
          if (!existing) return state;

          if (
            'imageId' in patch &&
            existing.imageId &&
            existing.imageId !== patch.imageId
          ) {
            void deleteReceiptImage(existing.imageId);
          }

          const nextFuelLogs = state.fuelLogs.map((l) =>
            l.id === id ? { ...l, ...patch } : l
          );

          const updatedVehicles = state.vehicles.map((v) =>
            v.id === existing.vehicleId
              ? {
                  ...v,
                  currentOdo: computeNextVehicleOdo({
                    vehicle: v,
                    fuelLogs: nextFuelLogs,
                    maintenanceLogs: state.maintenanceLogs,
                    previousLogOdo: existing.odo,
                    newLogOdo: patch.odo,
                  }),
                }
              : v
          );

          return {
            fuelLogs: nextFuelLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      deleteFuelLog: (id) =>
        set((state) => {
          const existing = state.fuelLogs.find((l) => l.id === id);
          if (!existing) return state;

          if (existing.imageId) {
            void deleteReceiptImage(existing.imageId);
          }

          const nextFuelLogs = state.fuelLogs.filter((l) => l.id !== id);
          const updatedVehicles = state.vehicles.map((v) =>
            v.id === existing.vehicleId
              ? {
                  ...v,
                  currentOdo: computeNextVehicleOdo({
                    vehicle: v,
                    fuelLogs: nextFuelLogs,
                    maintenanceLogs: state.maintenanceLogs,
                    previousLogOdo: existing.odo,
                  }),
                }
              : v
          );

          return {
            fuelLogs: nextFuelLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      // ======================== MAINTENANCE LOG CRUD ========================
      addMaintenanceLog: (input) =>
        set((state) => {
          const newLog: MaintenanceLog = {
            ...input,
            id: makeId('maint'),
            createdAt: new Date().toISOString(),
          };
          const nextMaintLogs = [...state.maintenanceLogs, newLog];

          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== input.vehicleId) return v;

            const nextSchedules = input.scheduleId
              ? v.schedules.map((sch) => {
                  if (sch.id !== input.scheduleId) return sch;
                  // Reset countdown automatically when performed at >= lastDoneOdo
                  if (input.odo >= sch.lastDoneOdo) {
                    return {
                      ...sch,
                      lastDoneOdo: Math.round(input.odo),
                      lastDoneDate: input.date,
                    };
                  }
                  return sch;
                })
              : v.schedules;

            return {
              ...v,
              currentOdo: computeNextVehicleOdo({
                vehicle: v,
                fuelLogs: state.fuelLogs,
                maintenanceLogs: nextMaintLogs,
                newLogOdo: input.odo,
              }),
              schedules: nextSchedules,
            };
          });

          return {
            maintenanceLogs: nextMaintLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      updateMaintenanceLog: (id, patch) =>
        set((state) => {
          const existing = state.maintenanceLogs.find((l) => l.id === id);
          if (!existing) return state;

          if (
            'imageId' in patch &&
            existing.imageId &&
            existing.imageId !== patch.imageId
          ) {
            void deleteReceiptImage(existing.imageId);
          }

          const nextMaintLogs = state.maintenanceLogs.map((l) =>
            l.id === id ? { ...l, ...patch } : l
          );

          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== existing.vehicleId) return v;

            const vehicleMaintLogs = nextMaintLogs.filter(
              (l) => l.vehicleId === v.id
            );

            let nextSchedules = v.schedules;
            if (existing.scheduleId && existing.scheduleId !== patch.scheduleId) {
              nextSchedules = syncScheduleWithLogs(
                nextSchedules,
                existing.scheduleId,
                vehicleMaintLogs
              );
            }
            if (patch.scheduleId) {
              nextSchedules = syncScheduleWithLogs(
                nextSchedules,
                patch.scheduleId,
                vehicleMaintLogs,
                { odo: Math.round(patch.odo), date: patch.date }
              );
            }

            return {
              ...v,
              currentOdo: computeNextVehicleOdo({
                vehicle: v,
                fuelLogs: state.fuelLogs,
                maintenanceLogs: nextMaintLogs,
                previousLogOdo: existing.odo,
                newLogOdo: patch.odo,
              }),
              schedules: nextSchedules,
            };
          });

          return {
            maintenanceLogs: nextMaintLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      deleteMaintenanceLog: (id) =>
        set((state) => {
          const existing = state.maintenanceLogs.find((l) => l.id === id);
          if (!existing) return state;

          if (existing.imageId) {
            void deleteReceiptImage(existing.imageId);
          }

          const nextMaintLogs = state.maintenanceLogs.filter((l) => l.id !== id);
          const updatedVehicles = state.vehicles.map((v) => {
            if (v.id !== existing.vehicleId) return v;
            const vehicleMaintLogs = nextMaintLogs.filter(
              (l) => l.vehicleId === v.id
            );

            const nextSchedules = existing.scheduleId
              ? syncScheduleWithLogs(
                  v.schedules,
                  existing.scheduleId,
                  vehicleMaintLogs
                )
              : v.schedules;

            return {
              ...v,
              currentOdo: computeNextVehicleOdo({
                vehicle: v,
                fuelLogs: state.fuelLogs,
                maintenanceLogs: nextMaintLogs,
                previousLogOdo: existing.odo,
              }),
              schedules: nextSchedules,
            };
          });

          return {
            maintenanceLogs: nextMaintLogs,
            vehicles: updatedVehicles,
            isSampleData: false,
          };
        }),

      // ======================== MAINTENANCE SCHEDULE CRUD ========================
      addMaintenanceSchedule: (schedule) =>
        set((state) => ({
          vehicles: state.vehicles.map((v) =>
            v.id === state.activeVehicleId
              ? {
                  ...v,
                  schedules: [
                    ...v.schedules,
                    { ...schedule, id: makeId('sch-custom') },
                  ],
                }
              : v
          ),
          isSampleData: false,
        })),

      updateMaintenanceSchedule: (scheduleId, patch) =>
        set((state) => ({
          vehicles: state.vehicles.map((v) =>
            v.id === state.activeVehicleId
              ? {
                  ...v,
                  schedules: v.schedules.map((sch) =>
                    sch.id === scheduleId ? { ...sch, ...patch } : sch
                  ),
                }
              : v
          ),
          isSampleData: false,
        })),

      toggleMaintenanceSchedule: (scheduleId) =>
        set((state) => ({
          vehicles: state.vehicles.map((v) =>
            v.id === state.activeVehicleId
              ? {
                  ...v,
                  schedules: v.schedules.map((sch) =>
                    sch.id === scheduleId ? { ...sch, enabled: !sch.enabled } : sch
                  ),
                }
              : v
          ),
          isSampleData: false,
        })),

      deleteMaintenanceSchedule: (scheduleId) =>
        set((state) => ({
          vehicles: state.vehicles.map((v) =>
            v.id === state.activeVehicleId
              ? {
                  ...v,
                  schedules: v.schedules.filter((sch) => sch.id !== scheduleId),
                }
              : v
          ),
          isSampleData: false,
        })),
    }),
    {
      name: 'motodash-storage-v1',
      version: 4,
      migrate: (persistedState: unknown, version: number) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return persistedState;
        }
        const state = persistedState as Partial<MotoDashState>;
        if (version < 3 && Array.isArray(state.vehicles)) {
          const idUpgradeMap: Record<string, string> = {
            'honda-sh-mode-125': 'honda-sh-mode-2027',
            'honda-vision-110': 'honda-vision-2026',
            'honda-air-blade-160': 'honda-air-blade-160-2026',
            'honda-air-blade-125': 'honda-air-blade-125-2026',
            'honda-lead-abs': 'honda-lead-abs-2026',
            'yamaha-grande-hybrid': 'yamaha-grande-2026',
            'honda-wave-alpha-110': 'honda-wave-alpha-2025',
            'honda-future-125-fi': 'honda-future-125-fi-2026',
            'yamaha-sirius-fi': 'yamaha-sirius-fi-2026',
            'yamaha-sirius-rc': 'yamaha-sirius-carb-2026',
            'honda-winner-x-2024': 'honda-winner-x-2024',
            'honda-winner-r-2026': 'honda-winner-r-2026',
            'yamaha-exciter-155-vva': 'yamaha-exciter-155-2026',
          };

          state.vehicles = state.vehicles.map((v) => {
            const mappedId = v.dbId ? idUpgradeMap[v.dbId] ?? v.dbId : undefined;
            const spec = findVehicleSpecById(mappedId);
            if (spec) {
              return {
                ...v,
                dbId: spec.id,
                modelGroup: spec.modelGroup,
                yearLabel: spec.yearLabel,
                yearVersion: spec.yearVersion,
                diffTag: spec.diffTag,
                badge: spec.badge ?? null,
                fuelTankLiters: spec.fuelTankLiters,
                engineOilMl: spec.engineOilMl,
                oilSpec: spec.oilSpec,
                gearOilMl: spec.gearOilMl,
                fuelConsumptionPer100Km: spec.fuelConsumptionPer100Km,
                benchmarkKmPerL: spec.benchmarkKmPerL,
                sourceUrl: spec.sourceUrl,
                manualUrl: spec.manualUrl ?? null,
                verifiedDate: spec.verifiedDate,
                specNotes: spec.specNotes ?? null,
              };
            }
            return v;
          });
        }
        if (version < 4 && Array.isArray(state.vehicles)) {
          state.vehicles = state.vehicles.map((v) => ({
            ...v,
            defaultFuelGrade: v.defaultFuelGrade ?? 'RON_95_III',
            defaultFuelRegion: v.defaultFuelRegion ?? 'zone1',
          }));
        }
        return state;
      },
      partialize: (state) => ({
        theme: state.theme,
        fuelTimeRange: state.fuelTimeRange,
        isSampleData: state.isSampleData,
        sampleBannerDismissed: state.sampleBannerDismissed,
        vehicles: state.vehicles,
        activeVehicleId: state.activeVehicleId,
        fuelLogs: state.fuelLogs,
        maintenanceLogs: state.maintenanceLogs,
        fuelPrices: state.fuelPrices,
        fuelPriceManualOverrides: state.fuelPriceManualOverrides,
      }),
    }
  )
);

import type {
  FuelGradeKey,
  FuelLog,
  FuelPriceTable,
  FuelRegion,
  MaintenanceLog,
  ThemeMode,
  Vehicle,
} from '../types/motodash';

export interface MotoDashBackupData {
  theme?: ThemeMode;
  vehicles: Vehicle[];
  activeVehicleId: string;
  fuelLogs: FuelLog[];
  maintenanceLogs: MaintenanceLog[];
  fuelPrices?: FuelPriceTable | null;
  fuelPriceManualOverrides?: Partial<Record<`${FuelGradeKey}_${FuelRegion}`, number>>;
}

export interface MotoDashBackupEnvelope {
  app: 'MotoDash';
  schemaVersion: 1;
  exportedAt: string;
  data: MotoDashBackupData;
}

export interface ValidatedBackupResult {
  ok: true;
  data: MotoDashBackupData;
  exportedAt: string | null;
  stats: {
    vehicleCount: number;
    fuelCount: number;
    maintenanceCount: number;
  };
}

export interface InvalidBackupResult {
  ok: false;
  error: string;
}

export type BackupValidationResult = ValidatedBackupResult | InvalidBackupResult;

const VALID_VEHICLE_TYPES = new Set(['scooter', 'underbone', 'manual']);
const VALID_COOLING_TYPES = new Set(['liquid', 'air']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNullablePositive(value: unknown): boolean {
  return value === null || value === undefined || isFinitePositive(value);
}

export function createBackupEnvelope(data: MotoDashBackupData): MotoDashBackupEnvelope {
  return {
    app: 'MotoDash',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function downloadBackupJson(data: MotoDashBackupData): string {
  const envelope = createBackupEnvelope(data);
  const jsonText = JSON.stringify(envelope, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const filename = `motodash-backup-${dateStamp}.json`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

export function validateBackupText(rawText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'File không phải định dạng JSON hợp lệ (lỗi cú pháp JSON).',
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Cấu trúc file sao lưu không hợp lệ.',
    };
  }

  if (parsed.app !== 'MotoDash' || !isRecord(parsed.data)) {
    return {
      ok: false,
      error: 'File này không phải bản sao lưu hợp lệ của ứng dụng MotoDash.',
    };
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null;
  const payload = parsed.data;

  // Validate vehicles array
  if (!Array.isArray(payload.vehicles) || payload.vehicles.length === 0) {
    return {
      ok: false,
      error: 'File sao lưu thiếu danh sách xe (vehicles phải có ít nhất 1 xe).',
    };
  }

  const vehicleIds = new Set<string>();
  for (let i = 0; i < payload.vehicles.length; i++) {
    const v = payload.vehicles[i];
    if (!isRecord(v)) {
      return { ok: false, error: `Dữ liệu xe thứ ${i + 1} không hợp lệ.` };
    }
    if (
      typeof v.id !== 'string' ||
      !v.id.trim() ||
      typeof v.name !== 'string' ||
      !v.name.trim() ||
      typeof v.brand !== 'string' ||
      typeof v.model !== 'string' ||
      typeof v.type !== 'string' ||
      !VALID_VEHICLE_TYPES.has(v.type) ||
      typeof v.coolingType !== 'string' ||
      !VALID_COOLING_TYPES.has(v.coolingType) ||
      !isFiniteNonNegative(v.currentOdo) ||
      !isNullablePositive(v.fuelTankLiters) ||
      !isNullablePositive(v.engineOilMl) ||
      !isNullablePositive(v.gearOilMl) ||
      !isNullablePositive(v.benchmarkKmPerL) ||
      !Array.isArray(v.schedules)
    ) {
      return {
        ok: false,
        error: `Thông số kỹ thuật hoặc lịch bảo dưỡng của xe thứ ${i + 1} bị thiếu hoặc sai kiểu dữ liệu.`,
      };
    }

    for (const sch of v.schedules) {
      if (
        !isRecord(sch) ||
        typeof sch.id !== 'string' ||
        typeof sch.name !== 'string' ||
        !isFinitePositive(sch.intervalKm) ||
        !isFiniteNonNegative(sch.lastDoneOdo) ||
        typeof sch.enabled !== 'boolean'
      ) {
        return {
          ok: false,
          error: `Một hạng mục trong lịch bảo dưỡng của xe "${v.name}" không hợp lệ.`,
        };
      }
    }

    vehicleIds.add(v.id);
  }

  // Validate fuelLogs
  if (!Array.isArray(payload.fuelLogs)) {
    return { ok: false, error: 'Trường nhật ký đổ xăng (fuelLogs) không hợp lệ.' };
  }
  for (let i = 0; i < payload.fuelLogs.length; i++) {
    const f = payload.fuelLogs[i];
    if (
      !isRecord(f) ||
      typeof f.id !== 'string' ||
      typeof f.vehicleId !== 'string' ||
      typeof f.date !== 'string' ||
      !isFiniteNonNegative(f.odo) ||
      !isFinitePositive(f.liters) ||
      !isFinitePositive(f.pricePerLiter) ||
      !isFinitePositive(f.totalCost) ||
      typeof f.isFullTank !== 'boolean'
    ) {
      return {
        ok: false,
        error: `Bản ghi đổ xăng thứ ${i + 1} bị thiếu hoặc sai kiểu dữ liệu.`,
      };
    }
  }

  // Validate maintenanceLogs
  if (!Array.isArray(payload.maintenanceLogs)) {
    return {
      ok: false,
      error: 'Trường nhật ký bảo dưỡng (maintenanceLogs) không hợp lệ.',
    };
  }
  for (let i = 0; i < payload.maintenanceLogs.length; i++) {
    const m = payload.maintenanceLogs[i];
    if (
      !isRecord(m) ||
      typeof m.id !== 'string' ||
      typeof m.vehicleId !== 'string' ||
      typeof m.date !== 'string' ||
      !isFiniteNonNegative(m.odo) ||
      typeof m.title !== 'string' ||
      !isFiniteNonNegative(m.cost)
    ) {
      return {
        ok: false,
        error: `Bản ghi bảo dưỡng thứ ${i + 1} bị thiếu hoặc sai kiểu dữ liệu.`,
      };
    }
  }

  const vehicles = payload.vehicles as Vehicle[];
  const rawActiveId =
    typeof payload.activeVehicleId === 'string' ? payload.activeVehicleId : '';
  const activeVehicleId = vehicleIds.has(rawActiveId)
    ? rawActiveId
    : vehicles[0].id;

  const theme =
    payload.theme === 'dark' || payload.theme === 'light'
      ? payload.theme
      : undefined;

  return {
    ok: true,
    exportedAt,
    data: {
      theme,
      vehicles,
      activeVehicleId,
      fuelLogs: payload.fuelLogs as FuelLog[],
      maintenanceLogs: payload.maintenanceLogs as MaintenanceLog[],
      fuelPrices: isRecord(payload.fuelPrices)
        ? (payload.fuelPrices as unknown as FuelPriceTable)
        : undefined,
      fuelPriceManualOverrides: isRecord(payload.fuelPriceManualOverrides)
        ? (payload.fuelPriceManualOverrides as Partial<
            Record<`${FuelGradeKey}_${FuelRegion}`, number>
          >)
        : undefined,
    },
    stats: {
      vehicleCount: vehicles.length,
      fuelCount: payload.fuelLogs.length,
      maintenanceCount: payload.maintenanceLogs.length,
    },
  };
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bike,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileJson,
  Fuel,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  MapPin,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  CoolingType,
  FuelGradeKey,
  FuelRegion,
  VehicleType,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  clearLocalAiApiKey,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_PRESETS,
  loadLocalAiConfig,
  saveLocalAiConfig,
} from '../../lib/aiClient';
import {
  formatBytesCompact,
  getReceiptImageStats,
  MEDIA_CHANGED_EVENT,
  type ReceiptStorageStats,
} from '../../lib/imageDb';
import { convertLitersPer100KmToKmPerL } from '../../data/vehiclesDb';
import {
  downloadBackupJson,
  validateBackupText,
  type ValidatedBackupResult,
} from '../../utils/backup';
import {
  formatDateVi,
  formatKm,
  formatKmPerL,
  formatVnd,
  getVehicleTypeLabel,
} from '../../utils/format';
import {
  FALLBACK_FUEL_PRICES,
  FUEL_GRADE_OPTIONS,
  FUEL_REGION_OPTIONS,
  formatTimeAgoVi,
  getFuelGradeLabel,
  getFuelRegionLabel,
  resolveActiveFuelPrice,
} from '../../utils/fuelPricing';

interface SettingsViewProps {
  onOpenVehiclePicker: () => void;
  onOpenGarage: () => void;
  onOpenAiChat?: () => void;
  focusAiKeyToken?: number;
  onNotify?: (msg: string, variant?: 'success' | 'error') => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

function parseOptionalPositive(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function SettingsView({
  onOpenVehiclePicker,
  onOpenGarage,
  onOpenAiChat,
  focusAiKeyToken = 0,
  onNotify,
  canInstallPwa = false,
  onInstallPwa,
}: SettingsViewProps) {
  const theme = useMotoStore((s) => s.theme);
  const setTheme = useMotoStore((s) => s.setTheme);
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const fuelLogs = useMotoStore((s) => s.fuelLogs);
  const maintenanceLogs = useMotoStore((s) => s.maintenanceLogs);
  const resetToSampleData = useMotoStore((s) => s.resetToSampleData);
  const updateActiveVehicleSpecs = useMotoStore(
    (s) => s.updateActiveVehicleSpecs
  );
  const importBackupData = useMotoStore((s) => s.importBackupData);
  const wipeAllDataForRealUse = useMotoStore((s) => s.wipeAllDataForRealUse);

  const fuelPrices = useMotoStore((s) => s.fuelPrices);
  const overrides = useMotoStore((s) => s.fuelPriceManualOverrides);
  const fuelStatus = useMotoStore((s) => s.fuelPriceStatus);
  const fuelError = useMotoStore((s) => s.fuelPriceError);
  const refreshFuelPrices = useMotoStore((s) => s.refreshFuelPrices);
  const setManualFuelPrice = useMotoStore((s) => s.setManualFuelPrice);
  const clearManualFuelPrice = useMotoStore((s) => s.clearManualFuelPrice);
  const updatePrefs = useMotoStore((s) => s.updateActiveVehicleFuelPrefs);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiConfigSectionRef = useRef<HTMLElement | null>(null);
  const aiKeyInputRef = useRef<HTMLInputElement | null>(null);

  // BYOK Gemini API Key & Model configuration (stored locally in localStorage only)
  const initialAiConfig = useMemo(() => loadLocalAiConfig(), []);
  const [aiApiKeyDraft, setAiApiKeyDraft] = useState(initialAiConfig.apiKey);
  const [aiModelDraft, setAiModelDraft] = useState(initialAiConfig.model);
  const [hasSavedApiKey, setHasSavedApiKey] = useState(
    Boolean(initialAiConfig.apiKey)
  );
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    if (focusAiKeyToken > 0) {
      aiConfigSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      window.setTimeout(() => {
        aiKeyInputRef.current?.focus();
      }, 260);
    }
  }, [focusAiKeyToken]);

  const handleSaveAiConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveLocalAiConfig({
      apiKey: aiApiKeyDraft,
      model: aiModelDraft || DEFAULT_GEMINI_MODEL,
    });
    setAiApiKeyDraft(saved.apiKey);
    setAiModelDraft(saved.model);
    setHasSavedApiKey(Boolean(saved.apiKey));
    onNotify?.(
      saved.apiKey
        ? `Đã lưu Gemini API Key cá nhân (model: ${saved.model})`
        : `Đã lưu model MotoAI: ${saved.model} (dùng /api/chat của server)`
    );
  };

  const handleClearAiKey = () => {
    const saved = clearLocalAiApiKey();
    setAiApiKeyDraft('');
    setHasSavedApiKey(false);
    setShowApiKey(false);
    onNotify?.(
      `Đã xóa API Key cá nhân — MotoAI sẽ dùng /api/chat (model: ${saved.model})`
    );
  };

  // Manual price override UI
  const [manualDraft, setManualDraft] = useState('');
  const [editingManual, setEditingManual] = useState(false);

  // Manual Vehicle Specs Editor modal state
  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [specName, setSpecName] = useState('');
  const [specBrand, setSpecBrand] = useState('');
  const [specModel, setSpecModel] = useState('');
  const [specYear, setSpecYear] = useState('');
  const [specPlate, setSpecPlate] = useState('');
  const [specType, setSpecType] = useState<VehicleType>('scooter');
  const [specCooling, setSpecCooling] = useState<CoolingType>('liquid');
  const [specOdo, setSpecOdo] = useState('0');
  const [specTank, setSpecTank] = useState('');
  const [specEngineOil, setSpecEngineOil] = useState('');
  const [specGearOil, setSpecGearOil] = useState('');
  const [specOilSpec, setSpecOilSpec] = useState('');
  const [specL100, setSpecL100] = useState('');
  const [specError, setSpecError] = useState<string | null>(null);

  // JSON Import validation & confirmation modal state
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] =
    useState<ValidatedBackupResult | null>(null);

  // 2-Step Wipe All Data modal state
  const [wipeModalOpen, setWipeModalOpen] = useState(false);
  const [wipeConfirmedCheck, setWipeConfirmedCheck] = useState(false);

  // IndexedDB stored receipt image stats
  const [mediaStats, setMediaStats] = useState<ReceiptStorageStats>({
    count: 0,
    totalBytes: 0,
  });

  useEffect(() => {
    let cancelled = false;
    const refreshStats = () => {
      void getReceiptImageStats().then((stats) => {
        if (!cancelled) {
          setMediaStats(stats);
        }
      });
    };

    refreshStats();
    window.addEventListener(MEDIA_CHANGED_EVENT, refreshStats);
    return () => {
      cancelled = true;
      window.removeEventListener(MEDIA_CHANGED_EVENT, refreshStats);
    };
  }, [vehicles.length, fuelLogs.length, maintenanceLogs.length]);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  const grade: FuelGradeKey = activeVehicle?.defaultFuelGrade ?? 'RON_95_III';
  const region: FuelRegion = activeVehicle?.defaultFuelRegion ?? 'zone1';
  const table = fuelPrices ?? FALLBACK_FUEL_PRICES;
  const resolved = resolveActiveFuelPrice({
    table: fuelPrices,
    overrides,
    grade,
    region,
  });

  const openManualSpecModal = () => {
    if (!activeVehicle) return;
    setSpecName(activeVehicle.name);
    setSpecBrand(activeVehicle.brand);
    setSpecModel(activeVehicle.model);
    setSpecYear(activeVehicle.yearVersion);
    setSpecPlate(activeVehicle.plateNumber ?? '');
    setSpecType(activeVehicle.type);
    setSpecCooling(activeVehicle.coolingType);
    setSpecOdo(String(activeVehicle.currentOdo));
    setSpecTank(
      activeVehicle.fuelTankLiters !== null
        ? String(activeVehicle.fuelTankLiters)
        : ''
    );
    setSpecEngineOil(
      activeVehicle.engineOilMl !== null ? String(activeVehicle.engineOilMl) : ''
    );
    setSpecGearOil(
      activeVehicle.gearOilMl !== null ? String(activeVehicle.gearOilMl) : ''
    );
    setSpecOilSpec(activeVehicle.oilSpec ?? '');
    setSpecL100(
      activeVehicle.fuelConsumptionPer100Km !== null &&
        activeVehicle.fuelConsumptionPer100Km !== undefined
        ? String(activeVehicle.fuelConsumptionPer100Km)
        : ''
    );
    setSpecError(null);
    setSpecModalOpen(true);
  };

  const parsedSpecL100 = parseOptionalPositive(specL100);
  const previewBenchmark = convertLitersPer100KmToKmPerL(parsedSpecL100);

  const handleSaveManualSpecs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!specName.trim()) {
      setSpecError('Vui lòng nhập tên hiển thị của xe.');
      return;
    }
    const parsedOdo = Number(specOdo.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsedOdo) || parsedOdo < 0) {
      setSpecError('Số km ODO không hợp lệ.');
      return;
    }

    updateActiveVehicleSpecs({
      name: specName.trim(),
      brand: specBrand.trim() || 'Tự nhập',
      model: specModel.trim() || specName.trim(),
      yearVersion: specYear.trim() || 'Tùy chỉnh thủ công',
      plateNumber: specPlate.trim() || undefined,
      type: specType,
      coolingType: specCooling,
      currentOdo: Math.round(parsedOdo),
      fuelTankLiters: parseOptionalPositive(specTank),
      engineOilMl: parseOptionalPositive(specEngineOil),
      gearOilMl: specType === 'scooter' ? parseOptionalPositive(specGearOil) : null,
      oilSpec: specOilSpec.trim() || null,
      fuelConsumptionPer100Km: parsedSpecL100,
      benchmarkKmPerL: previewBenchmark,
    });

    setSpecModalOpen(false);
    onNotify?.(`Đã cập nhật thông số kỹ thuật cho ${specName.trim()}`);
  };

  const handleSaveManualPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(manualDraft.replace(/[^0-9]/g, ''));
    if (Number.isFinite(numeric) && numeric >= 1000 && numeric <= 200000) {
      setManualFuelPrice(grade, region, numeric);
      setEditingManual(false);
      onNotify?.(`Đã lưu giá xăng thủ công: ${formatVnd(numeric)}/L`);
    }
  };

  const handleExportBackup = () => {
    const filename = downloadBackupJson({
      theme,
      vehicles,
      activeVehicleId,
      fuelLogs,
      maintenanceLogs,
      fuelPrices,
      fuelPriceManualOverrides: overrides,
    });
    onNotify?.(`Đã xuất file sao lưu: ${filename}`);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);

    try {
      const text = await file.text();
      const validation = validateBackupText(text);
      if (!validation.ok) {
        setImportError(validation.error);
        onNotify?.(`File sao lưu không hợp lệ: ${validation.error}`, 'error');
        return;
      }
      setPendingImport(validation);
    } catch {
      const msg = 'Không thể đọc nội dung file đã chọn.';
      setImportError(msg);
      onNotify?.(msg, 'error');
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    importBackupData(pendingImport.data);
    const { vehicleCount, fuelCount, maintenanceCount } = pendingImport.stats;
    setPendingImport(null);
    setImportError(null);
    onNotify?.(
      `Đã khôi phục ${vehicleCount} xe, ${fuelCount} lần xăng & ${maintenanceCount} bảo dưỡng`
    );
  };

  const handleResetSample = () => {
    resetToSampleData();
    onNotify?.('Đã nạp lại bộ dữ liệu mẫu ban đầu');
  };

  const handleConfirmWipe = () => {
    if (!wipeConfirmedCheck) return;
    wipeAllDataForRealUse();
    setWipeModalOpen(false);
    setWipeConfirmedCheck(false);
    onNotify?.('Đã xóa sạch dữ liệu cũ — Hãy chọn dòng xe thật của bạn!');
    onOpenVehiclePicker();
  };

  return (
    <div className="space-y-4">
      {/* PWA Offline-First Status & Install Card */}
      <section className="moto-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-300">
              <Smartphone className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Ứng dụng PWA Offline-First
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  Sẵn sàng offline
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Cài MotoDash lên màn hình chính điện thoại để mở toàn màn hình mượt như app native và dùng hoàn toàn không cần mạng.
              </p>
            </div>
          </div>

          {canInstallPwa && onInstallPwa ? (
            <button
              type="button"
              onClick={onInstallPwa}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 px-4 text-xs font-bold text-slate-950 shadow-sm cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Cài lên màn hình chính</span>
            </button>
          ) : (
            <p className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-400">
              iOS Safari: <strong>Chia sẻ → Thêm vào MH chính</strong> • Android Chrome: <strong>Menu ⋮ → Cài đặt ứng dụng</strong>
            </p>
          )}
        </div>
      </section>

      {/* Appearance */}
      <section className="moto-card rounded-3xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Giao diện hiển thị
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Mặc định Automotive Dark Mode tối ưu cho mắt khi sử dụng ngoài trời tối
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border px-4 text-sm font-semibold transition-all cursor-pointer ${
              theme === 'dark'
                ? 'border-teal-400/60 bg-teal-500/12 text-teal-300 ring-1 ring-teal-400/30'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0F131C] dark:text-slate-400'
            }`}
          >
            <Moon className="h-4 w-4" />
            <span>Dark Mode</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border px-4 text-sm font-semibold transition-all cursor-pointer ${
              theme === 'light'
                ? 'border-sky-500 bg-sky-500/10 text-sky-700 ring-1 ring-sky-500/30'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0F131C] dark:text-slate-400'
            }`}
          >
            <Sun className="h-4 w-4" />
            <span>Light Mode</span>
          </button>
        </div>
      </section>

      {/* Active Vehicle & Manual Specs Editor */}
      {activeVehicle && (
        <section className="moto-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                <Bike className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeVehicle.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {getVehicleTypeLabel(activeVehicle.type)} • ODO{' '}
                  <span className="font-numeric font-semibold text-slate-700 dark:text-slate-200">
                    {formatKm(activeVehicle.currentOdo)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openManualSpecModal}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-teal-500/40 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-100 cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-teal-500" />
                <span>Sửa thông số thủ công</span>
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-500/12 px-3.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
              >
                <Bike className="h-3.5 w-3.5" />
                <span>Garage ({vehicles.length} xe)</span>
              </button>
              <button
                type="button"
                onClick={onOpenVehiclePicker}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500/12 px-3.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Đổi dòng xe</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Default Fuel Grade & Region per Vehicle */}
      {activeVehicle && (
        <section className="moto-card rounded-3xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-300">
                <Fuel className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Loại xăng &amp; Vùng giá mặc định
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Áp dụng tự động cho Dự tính đổ xăng &amp; Form nhập liệu của{' '}
                  <strong>{activeVehicle.model}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void refreshFuelPrices(true)}
              disabled={fuelStatus === 'loading'}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:border-teal-500/40 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${fuelStatus === 'loading' ? 'animate-spin text-teal-500' : ''}`}
              />
              <span>
                {fuelStatus === 'loading' ? 'Đang cập nhật...' : 'Cập nhật giá ngay'}
              </span>
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {/* Fuel Grade Picker */}
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Loại xăng hay đổ
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {FUEL_GRADE_OPTIONS.map((opt) => {
                  const active = grade === opt.key;
                  const item = table.items[opt.key];
                  const price = region === 'zone2' ? item.zone2 : item.zone1;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updatePrefs({ defaultFuelGrade: opt.key })}
                      className={`flex min-h-[60px] flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-teal-500 bg-teal-500/12 ring-1 ring-teal-500/30 dark:border-teal-400'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0E121A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {opt.label}
                        </span>
                        <span className="font-numeric text-xs font-bold text-teal-600 dark:text-teal-300">
                          {formatVnd(price)}
                        </span>
                      </div>
                      <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.shortDesc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Region Picker */}
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Vùng giá Petrolimex
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FUEL_REGION_OPTIONS.map((opt) => {
                  const active = region === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updatePrefs({ defaultFuelRegion: opt.key })}
                      className={`flex min-h-[56px] items-start gap-2.5 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-500/12 ring-1 ring-sky-500/30 dark:border-sky-400'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0E121A]'
                      }`}
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                      <div>
                        <span className="block text-xs font-bold text-slate-900 dark:text-white">
                          {opt.label}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {opt.shortDesc}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Price Status & Manual Override */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E121A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-slate-600 dark:text-slate-300">
                      Đơn giá đang áp dụng cho{' '}
                      <strong>
                        {getFuelGradeLabel(grade)} ({getFuelRegionLabel(region)})
                      </strong>
                      :{' '}
                      <strong className="whitespace-nowrap font-numeric text-sm text-teal-600 dark:text-teal-300">
                        {formatVnd(resolved.price)}/L
                      </strong>
                    </p>
                    {fuelStatus === 'offline_fallback' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        <WifiOff className="h-2.5 w-2.5" />
                        Đang dùng giá lưu gần nhất
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Đã đồng bộ
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Áp dụng từ {table.effectiveDate}
                    {fuelPrices?.fetchedAt
                      ? ` • Đồng bộ ${formatTimeAgoVi(fuelPrices.fetchedAt)}`
                      : ''}
                  </p>
                  {fuelStatus === 'offline_fallback' && fuelError && (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                      Chi tiết lỗi: {fuelError}
                    </p>
                  )}
                </div>

                {!editingManual ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setManualDraft(String(resolved.price));
                        setEditingManual(true);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-sky-500/40 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-200 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Nhập giá thủ công</span>
                    </button>
                    {resolved.isManualOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          clearManualFuelPrice(grade, region);
                          onNotify?.('Đã khôi phục giá xăng niêm yết Petrolimex');
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-slate-200 px-3 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Khôi phục niêm yết</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveManualPrice}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="number"
                      min={1000}
                      max={200000}
                      step={10}
                      value={manualDraft}
                      onChange={(e) => setManualDraft(e.target.value)}
                      aria-label="Giá xăng thủ công (VNĐ/lít)"
                      className="h-10 w-32 rounded-xl border border-teal-500 bg-white px-3 font-numeric text-xs font-semibold text-slate-900 focus:outline-none dark:bg-[#0B0D12] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-teal-500 px-3 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Lưu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingManual(false)}
                      className="min-h-[40px] px-2 text-xs text-slate-500 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Gemini API Key & Model Configuration (BYOK + Vercel Server Fallback) */}
      <section
        ref={aiConfigSectionRef}
        id="gemini-api-key-settings"
        className="moto-card rounded-3xl p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500/20 to-indigo-500/20 text-teal-600 dark:text-teal-300">
              <KeyRound className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Cấu hình Gemini API Key (MotoAI)
                </h2>
                {hasSavedApiKey ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Đang dùng Key cá nhân
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    Mặc định: Server /api/chat
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Nhập API Key Google AI Studio để dùng MotoAI trực tiếp (hoạt động cả trên GitHub Pages lẫn Vercel). Nếu bỏ trống, app tự dùng endpoint <code className="font-numeric">/api/chat</code> của máy chủ Vercel.
              </p>
            </div>
          </div>

          {onOpenAiChat && (
            <button
              type="button"
              onClick={onOpenAiChat}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-500/15 px-3.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-500/25 dark:text-teal-300 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Mở MotoAI</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSaveAiConfig} className="mt-4 space-y-4">
          {/* API Key Input with Show/Hide toggle */}
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Gemini API Key cá nhân (BYOK)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  ref={aiKeyInputRef}
                  id="gemini-api-key-input"
                  type={showApiKey ? 'text' : 'password'}
                  value={aiApiKeyDraft}
                  onChange={(e) => setAiApiKeyDraft(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="AIzaSy... (để trống nếu dùng key máy chủ Vercel)"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-11 font-numeric text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                  title={showApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <p className="mt-2 rounded-xl border border-teal-500/20 bg-teal-500/8 px-3 py-2 text-[11px] leading-relaxed text-teal-800 dark:text-teal-200">
              Key cá nhân chỉ lưu cục bộ trên trình duyệt của bạn, không gửi đi đâu ngoài máy chủ Google AI. (Cũng không xuất vào file sao lưu JSON.)
            </p>
          </div>

          {/* Model Quick Select & Editable Input */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Chọn nhanh Model Gemini (hỗ trợ đọc ảnh)
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {GEMINI_MODEL_PRESETS.map((preset) => {
                const selected = aiModelDraft.trim() === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAiModelDraft(preset.id)}
                    className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-teal-500 bg-teal-500/12 ring-1 ring-teal-500/30 dark:border-teal-400'
                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0E121A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {preset.label}
                      </span>
                      <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                        {preset.badge}
                      </span>
                    </div>
                    <span className="mt-1 font-numeric text-[10px] text-slate-500 dark:text-slate-400">
                      {preset.id}
                    </span>
                    <span className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {preset.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="mt-3 block">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Hoặc sửa tên model thủ công (hỗ trợ hậu tố -preview / phiên bản cụ thể từ Google AI Studio)
              </span>
              <input
                type="text"
                value={aiModelDraft}
                onChange={(e) => setAiModelDraft(e.target.value)}
                placeholder={DEFAULT_GEMINI_MODEL}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
              />
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>Lưu cấu hình AI</span>
            </button>

            {hasSavedApiKey && (
              <button
                type="button"
                onClick={handleClearAiKey}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa key</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Backup & Restore (.json) */}
      <section className="moto-card rounded-3xl p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <FileJson className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Lưu trữ Offline-First — Sao lưu &amp; Khôi phục (.json)
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Xuất toàn bộ danh sách xe ({vehicles.length} xe), nhật ký đổ xăng ({fuelLogs.length}), bảo dưỡng ({maintenanceLogs.length}), lịch bảo dưỡng và tùy chọn xăng/vùng giá ra file JSON. File khôi phục sẽ được kiểm tra cấu trúc hợp lệ trước khi thay thế dữ liệu.
            </p>
            <p className="mt-2 rounded-xl border border-indigo-500/20 bg-indigo-500/8 px-3 py-2 text-[11px] leading-relaxed text-indigo-800 dark:text-indigo-200">
              File sao lưu JSON chỉ chứa dữ liệu chữ và số (không bao gồm ảnh hóa đơn và tuyệt đối không xuất GEMINI_API_KEY cá nhân để đảm bảo bảo mật).
            </p>

            {importError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2.5 text-xs text-rose-800 dark:text-rose-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <div className="flex-1">
                  <p className="font-bold">File sao lưu không hợp lệ — Chưa ghi đè dữ liệu</p>
                  <p className="mt-0.5">{importError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImportError(null)}
                  aria-label="Đóng lỗi"
                  className="text-rose-500 hover:opacity-75 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Xuất sao lưu (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-500/50 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-100 cursor-pointer"
              >
                <Upload className="h-4 w-4 text-sky-500" />
                <span>Khôi phục từ file (.json)</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleFileSelected(e)}
                className="hidden"
                aria-label="Chọn file sao lưu MotoDash JSON"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Storage Reset & Wipe for Real Use */}
      <section className="moto-card rounded-3xl p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
            <HardDrive className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quản lý dữ liệu cục bộ &amp; Bộ nhớ ảnh
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Toàn bộ dữ liệu lưu trực tiếp trên thiết bị của bạn (không cần tài khoản hay máy chủ). Bạn có thể nạp lại dữ liệu mẫu để thử nghiệm hoặc xóa sạch toàn bộ để bắt đầu ghi sổ thật.
            </p>
            <div className="mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-200">
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-teal-500" />
              <span>
                Đang lưu{' '}
                <strong className="font-numeric text-slate-950 dark:text-white">
                  {mediaStats.count}
                </strong>{' '}
                ảnh hóa đơn trong thiết bị
                {mediaStats.count > 0 && (
                  <span className="ml-1 font-numeric text-[11px] text-slate-500 dark:text-slate-400">
                    ({formatBytesCompact(mediaStats.totalBytes)})
                  </span>
                )}
              </span>
            </div>
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetSample}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Nạp lại dữ liệu mẫu</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWipeConfirmedCheck(false);
                  setWipeModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Xóa sạch dữ liệu để dùng thật</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* MODAL 1: Manual Vehicle Specs Editor */}
      <AnimatePresence>
        {specModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-spec-modal-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSpecModalOpen(false)}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 36 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-[#232936] dark:bg-[#141821]"
            >
              <div className="shrink-0 border-b border-slate-200/80 px-5 pb-3.5 pt-4 dark:border-[#232936]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3
                      id="manual-spec-modal-title"
                      className="text-base font-bold text-slate-950 dark:text-white"
                    >
                      Chỉnh sửa thông số xe thủ công
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Giữ nguyên toàn bộ lịch sử xăng &amp; bảo dưỡng hiện có
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpecModalOpen(false)}
                    aria-label="Đóng"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <form
                id="manual-vehicle-specs-form"
                onSubmit={handleSaveManualSpecs}
                className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
              >
                {specError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {specError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tên hiển thị <span className="text-rose-500">*</span>
                    </span>
                    <input
                      type="text"
                      value={specName}
                      onChange={(e) => {
                        setSpecName(e.target.value);
                        setSpecError(null);
                      }}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Biển số xe
                    </span>
                    <input
                      type="text"
                      value={specPlate}
                      onChange={(e) => setSpecPlate(e.target.value)}
                      placeholder="VD: 59-X3 868.68"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Hãng xe
                    </span>
                    <input
                      type="text"
                      value={specBrand}
                      onChange={(e) => setSpecBrand(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Đời xe / Phiên bản
                    </span>
                    <input
                      type="text"
                      value={specYear}
                      onChange={(e) => setSpecYear(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Loại xe
                    </span>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      {(['scooter', 'underbone', 'manual'] as VehicleType[]).map(
                        (t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setSpecType(t)}
                            className={`min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                              specType === t
                                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                            }`}
                          >
                            {getVehicleTypeLabel(t)}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Hệ thống làm mát
                    </span>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSpecCooling('liquid')}
                        className={`min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                          specCooling === 'liquid'
                            ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                        }`}
                      >
                        Dung dịch
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpecCooling('air')}
                        className={`min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                          specCooling === 'air'
                            ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                        }`}
                      >
                        Không khí
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ODO hiện tại (km)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={specOdo}
                      onChange={(e) => setSpecOdo(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Bình xăng (L)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={specTank}
                      onChange={(e) => setSpecTank(e.target.value)}
                      placeholder="4,4"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nhớt máy (ml)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={specEngineOil}
                      onChange={(e) => setSpecEngineOil(e.target.value)}
                      placeholder="800"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                  {specType === 'scooter' && (
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Nhớt láp (ml)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={specGearOil}
                        onChange={(e) => setSpecGearOil(e.target.value)}
                        placeholder="130"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  )}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tiêu hao (L/100km)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={specL100}
                      onChange={(e) => setSpecL100(e.target.value)}
                      placeholder="2,23"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                    {previewBenchmark !== null && (
                      <span className="mt-0.5 block font-numeric text-[10px] text-teal-600 dark:text-teal-300">
                        ≈ {formatKmPerL(previewBenchmark)}
                      </span>
                    )}
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Chuẩn nhớt
                    </span>
                    <input
                      type="text"
                      value={specOilSpec}
                      onChange={(e) => setSpecOilSpec(e.target.value)}
                      placeholder="JASO MB 10W-30"
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                </div>
              </form>

              <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-[#232936] dark:bg-[#10141C]">
                <button
                  type="button"
                  onClick={() => setSpecModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  form="manual-vehicle-specs-form"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500 px-5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Check className="h-4 w-4 stroke-[2.5]" />
                  <span>Lưu thông số</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Confirm Validated JSON Import */}
      <AnimatePresence>
        {pendingImport && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-confirm-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingImport(null)}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#232936] dark:bg-[#141821]"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="import-confirm-title"
                    className="text-base font-bold text-slate-950 dark:text-white"
                  >
                    File sao lưu hợp lệ!
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Nội dung sẵn sàng khôi phục:
                  </p>
                  <ul className="mt-2 space-y-1 font-numeric text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <li>• {pendingImport.stats.vehicleCount} xe trong Garage</li>
                    <li>• {pendingImport.stats.fuelCount} bản ghi đổ xăng</li>
                    <li>• {pendingImport.stats.maintenanceCount} bản ghi bảo dưỡng</li>
                  </ul>
                  {pendingImport.exportedAt && (
                    <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      Ngày xuất: {formatDateVi(pendingImport.exportedAt.slice(0, 10))}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    Thao tác này sẽ thay thế dữ liệu hiện tại bằng bản sao lưu. Tiếp tục?
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="min-h-[44px] rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  Khôi phục ngay
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: 2-Step Confirmation — Wipe All Data for Real Use */}
      <AnimatePresence>
        {wipeModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wipe-modal-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setWipeModalOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-sm rounded-3xl border border-rose-500/30 bg-white p-5 shadow-2xl dark:bg-[#141821]"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="wipe-modal-title"
                    className="text-base font-bold text-slate-950 dark:text-white"
                  >
                    Xóa sạch dữ liệu để dùng thật?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Toàn bộ <strong>{vehicles.length} xe</strong>,{' '}
                    <strong>{fuelLogs.length} lần đổ xăng</strong> và{' '}
                    <strong>{maintenanceLogs.length} lần bảo dưỡng</strong> hiện tại sẽ bị xóa khỏi thiết bị để bắt đầu sổ trắng.
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Mẹo: Nên bấm <strong>Xuất file sao lưu (.json)</strong> trước nếu bạn có dữ liệu thật quan trọng.
                  </p>
                </div>
              </div>

              {/* Step 2 Mandatory Checkbox */}
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/8 p-3 text-xs text-rose-900 dark:text-rose-200">
                <input
                  type="checkbox"
                  checked={wipeConfirmedCheck}
                  onChange={(e) => setWipeConfirmedCheck(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-rose-500"
                />
                <span>
                  Tôi xác nhận xóa vĩnh viễn toàn bộ dữ liệu hiện tại để bắt đầu dùng thật.
                </span>
              </label>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWipeModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!wipeConfirmedCheck}
                  onClick={handleConfirmWipe}
                  className="min-h-[44px] rounded-xl bg-rose-500 px-4 text-xs font-bold text-white shadow-sm transition-opacity hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Xóa sạch &amp; Dùng thật
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

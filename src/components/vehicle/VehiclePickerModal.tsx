import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Bike,
  Calendar,
  Check,
  ChevronRight,
  Droplets,
  ExternalLink,
  FileText,
  Fuel,
  Gauge,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type {
  CoolingType,
  Vehicle,
  VehicleDbSpec,
  VehicleType,
} from '../../types/motodash';
import {
  VEHICLES_DB,
  convertLitersPer100KmToKmPerL,
  getBrandsSummary,
  getModelFamiliesByBrand,
} from '../../data/vehiclesDb';
import { useMotoStore } from '../../store/useMotoStore';
import {
  formatKmPerL,
  formatLiters,
  getVehicleTypeLabel,
} from '../../utils/format';

interface VehiclePickerModalProps {
  open: boolean;
  onClose: () => void;
  activeVehicle?: Vehicle;
  mode?: 'replace' | 'add';
  onCompleted?: (msg: string) => void;
}

type PickerStep = 'brand' | 'model' | 'year' | 'custom';
type TypeFilter = 'all' | VehicleType;

function parseOptionalPositiveNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function VehiclePickerModal({
  open,
  onClose,
  activeVehicle,
  mode = 'replace',
  onCompleted,
}: VehiclePickerModalProps) {
  const applyDbVehicleToActive = useMotoStore((s) => s.applyDbVehicleToActive);
  const applyCustomVehicleToActive = useMotoStore((s) => s.applyCustomVehicleToActive);
  const addDbVehicle = useMotoStore((s) => s.addDbVehicle);
  const addCustomVehicle = useMotoStore((s) => s.addCustomVehicle);
  const isAddMode = mode === 'add';

  const [step, setStep] = useState<PickerStep>('brand');
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedModelGroup, setSelectedModelGroup] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedSpec, setSelectedSpec] = useState<VehicleDbSpec | null>(null);

  // Quick overrides when applying a DB vehicle
  const [overrideName, setOverrideName] = useState('');
  const [overridePlate, setOverridePlate] = useState('');
  const [overrideOdo, setOverrideOdo] = useState('');

  // Custom vehicle form state
  const [customBrand, setCustomBrand] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [customYear, setCustomYear] = useState('');
  const [customPlate, setCustomPlate] = useState('');
  const [customType, setCustomType] = useState<VehicleType>('scooter');
  const [customCooling, setCustomCooling] = useState<CoolingType>('air');
  const [customOdo, setCustomOdo] = useState('0');
  const [customTank, setCustomTank] = useState('');
  const [customEngineOil, setCustomEngineOil] = useState('');
  const [customGearOil, setCustomGearOil] = useState('');
  const [customOilSpec, setCustomOilSpec] = useState('JASO MB • SAE 10W-30');
  const [customLitersPer100, setCustomLitersPer100] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const brandsSummary = useMemo(() => getBrandsSummary(), []);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setTypeFilter('all');
    setCustomError(null);

    if (isAddMode) {
      setSelectedSpec(null);
      setOverrideName('');
      setOverridePlate('');
      setOverrideOdo('0');
      setCustomBrand('');
      setCustomModel('');
      setCustomYear('');
      setCustomPlate('');
      setCustomOdo('0');
      setCustomTank('');
      setCustomEngineOil('');
      setCustomGearOil('');
      setCustomLitersPer100('');
      setSelectedBrand(null);
      setSelectedModelGroup(null);
      setStep('brand');
      return;
    }

    setOverridePlate(activeVehicle?.plateNumber ?? '');
    setOverrideOdo(String(activeVehicle?.currentOdo ?? 0));
    setCustomOdo(String(activeVehicle?.currentOdo ?? 0));

    const matching = VEHICLES_DB.find((v) => v.id === activeVehicle?.dbId) ?? null;
    setSelectedSpec(matching);
    setOverrideName(matching ? `${matching.brand} ${matching.model}` : '');
    setSelectedBrand(matching?.brand ?? null);
    setSelectedModelGroup(matching?.modelGroup ?? null);
    setStep(activeVehicle?.dbId === null ? 'custom' : 'brand');
  }, [open, activeVehicle, isAddMode]);

  const modelFamilies = useMemo(() => {
    if (!selectedBrand) return [];
    const list = getModelFamiliesByBrand(selectedBrand);
    if (typeFilter === 'all') return list;
    return list.filter((f) => f.type === typeFilter);
  }, [selectedBrand, typeFilter]);

  const selectedFamily = useMemo(() => {
    if (!selectedBrand || !selectedModelGroup) return null;
    return (
      getModelFamiliesByBrand(selectedBrand).find(
        (f) => f.modelGroup === selectedModelGroup
      ) ?? null
    );
  }, [selectedBrand, selectedModelGroup]);

  const globalSearchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return [...VEHICLES_DB]
      .filter((item) =>
        `${item.brand} ${item.modelGroup} ${item.model} ${item.yearLabel} ${item.diffTag}`
          .toLowerCase()
          .includes(q)
      )
      .sort((a, b) => b.sortYear - a.sortYear);
  }, [search]);

  const isSearching = search.trim().length > 0 && step !== 'custom';

  const handleChooseBrand = (brand: string) => {
    setSelectedBrand(brand);
    setSelectedModelGroup(null);
    setTypeFilter('all');
    setStep('model');
  };

  const handleChooseModelGroup = (modelGroup: string) => {
    setSelectedModelGroup(modelGroup);
    const family = selectedBrand
      ? getModelFamiliesByBrand(selectedBrand).find((f) => f.modelGroup === modelGroup)
      : null;
    if (family && family.generations.length > 0) {
      const newest = family.generations[0];
      setSelectedSpec(newest);
      setOverrideName(`${newest.brand} ${newest.model}`);
    }
    setStep('year');
  };

  const handleSelectSpec = (spec: VehicleDbSpec) => {
    setSelectedSpec(spec);
    setOverrideName(`${spec.brand} ${spec.model}`);
  };

  const handleApplySelectedSpec = () => {
    if (!selectedSpec) return;
    const parsedOdo = Number(overrideOdo.replace(/[^0-9]/g, ''));
    const payload = {
      name: overrideName.trim() || `${selectedSpec.brand} ${selectedSpec.model}`,
      plateNumber: overridePlate,
      currentOdo: Number.isFinite(parsedOdo)
        ? parsedOdo
        : isAddMode
          ? 0
          : activeVehicle?.currentOdo ?? 0,
    };

    if (isAddMode) {
      addDbVehicle(selectedSpec, payload);
      onCompleted?.(`Đã thêm xe mới: ${payload.name}`);
    } else {
      applyDbVehicleToActive(selectedSpec, payload);
      onCompleted?.(`Đã cập nhật dòng xe: ${payload.name}`);
    }
    onClose();
  };

  const handleCustomTypeChange = (nextType: VehicleType) => {
    setCustomType(nextType);
    if (nextType === 'scooter') {
      if (customOilSpec.includes('JASO MA')) {
        setCustomOilSpec('JASO MB • SAE 10W-30');
      }
    } else {
      setCustomGearOil('');
      if (customOilSpec.includes('JASO MB')) {
        setCustomOilSpec(
          nextType === 'manual' ? 'JASO MA2 • SAE 10W-40' : 'JASO MA • SAE 10W-30'
        );
      }
    }
  };

  const customL100 = parseOptionalPositiveNumber(customLitersPer100);
  const previewBenchmark = convertLitersPer100KmToKmPerL(customL100);

  const handleSaveCustomVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedModel = customModel.trim();
    if (!trimmedModel) {
      setCustomError('Vui lòng nhập tên dòng xe (ví dụ: Suzuki Satria, Vespa Sprint...).');
      return;
    }
    const parsedOdo = Number(customOdo.replace(/[^0-9]/g, ''));
    const brandName = customBrand.trim() || 'Xe cá nhân';

    const customPayload = {
      name: `${brandName} ${trimmedModel}`.trim(),
      brand: brandName,
      model: trimmedModel,
      yearVersion: customYear.trim() || 'Tự nhập thông số',
      plateNumber: customPlate.trim() || undefined,
      type: customType,
      coolingType: customCooling,
      currentOdo: Number.isFinite(parsedOdo) ? parsedOdo : 0,
      fuelTankLiters: parseOptionalPositiveNumber(customTank),
      engineOilMl: parseOptionalPositiveNumber(customEngineOil),
      gearOilMl:
        customType === 'scooter' ? parseOptionalPositiveNumber(customGearOil) : null,
      oilSpec: customOilSpec.trim() || null,
      fuelConsumptionPer100Km: customL100,
      benchmarkKmPerL: previewBenchmark,
    };

    if (isAddMode) {
      addCustomVehicle(customPayload);
      onCompleted?.(`Đã thêm xe mới: ${customPayload.name}`);
    } else {
      applyCustomVehicleToActive(customPayload);
      onCompleted?.(`Đã cập nhật xe tự nhập: ${customPayload.name}`);
    }
    onClose();
  };

  const handleBackStep = () => {
    if (step === 'year') {
      setStep('model');
    } else if (step === 'model' || step === 'custom') {
      setStep('brand');
    }
  };

  const renderGenerationCard = (spec: VehicleDbSpec) => {
    const isSelected = selectedSpec?.id === spec.id;
    const isCurrentActive = activeVehicle?.dbId === spec.id;
    return (
      <div
        key={spec.id}
        role="button"
        tabIndex={0}
        onClick={() => handleSelectSpec(spec)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleSelectSpec(spec);
          }
        }}
        className={`rounded-2xl border p-3.5 transition-all cursor-pointer ${
          isSelected
            ? 'border-teal-500 bg-teal-500/8 ring-1 ring-teal-500/35 dark:border-teal-400/70 dark:bg-teal-500/10'
            : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 font-numeric text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-950">
                <Calendar className="h-3 w-3" />
                {spec.yearLabel}
              </span>
              {spec.badge && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  {spec.badge}
                </span>
              )}
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {isSearching ? `${spec.brand} ${spec.model}` : spec.model}
              </h3>
              {isCurrentActive && (
                <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  Đang dùng
                </span>
              )}
            </div>

            {/* Differentiation Tag */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-md border border-teal-500/25 bg-teal-500/10 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-200">
                {spec.diffTag}
              </span>
            </div>
          </div>

          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
              isSelected
                ? 'border-teal-500 bg-teal-500 text-slate-950'
                : 'border-slate-300 dark:border-slate-600'
            }`}
          >
            {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
          </span>
        </div>

        {/* Spec telemetry pills */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-numeric font-medium text-slate-700 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-slate-200 dark:ring-slate-800">
            <Fuel className="h-3 w-3 text-teal-500" />
            {spec.fuelTankLiters !== null ? formatLiters(spec.fuelTankLiters) : '—'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-numeric font-medium text-slate-700 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-slate-200 dark:ring-slate-800">
            <Droplets className="h-3 w-3 text-amber-500" />
            Máy {spec.engineOilMl ?? '—'} ml
          </span>
          {spec.type === 'scooter' && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-numeric font-medium text-slate-700 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-slate-200 dark:ring-slate-800">
              Láp {spec.gearOilMl ?? '—'} ml
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-numeric font-medium text-teal-700 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-teal-300 dark:ring-slate-800">
            <Gauge className="h-3 w-3" />
            {spec.benchmarkKmPerL !== null
              ? formatKmPerL(spec.benchmarkKmPerL)
              : 'Chưa công bố riêng'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 font-medium text-slate-600 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-slate-300 dark:ring-slate-800">
            {spec.coolingType === 'liquid' ? (
              <>
                <Thermometer className="h-3 w-3 text-sky-500" />
                Dung dịch
              </>
            ) : (
              <>
                <Wind className="h-3 w-3 text-slate-400" />
                Không khí
              </>
            )}
          </span>
        </div>

        {/* Spec note & official links when selected */}
        {isSelected && (
          <div className="mt-2.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
            {spec.specNotes && (
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {spec.specNotes}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              <a
                href={spec.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline dark:text-teal-300"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>Trang hãng</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
              {spec.manualUrl && (
                <a
                  href={spec.manualUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300"
                >
                  <FileText className="h-3 w-3" />
                  <span>HDSD PDF</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-picker-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          {/* Modal / Sheet Container */}
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-[#232936] dark:bg-[#141821]"
          >
            {/* Header */}
            <div className="shrink-0 border-b border-slate-200/80 px-5 pb-3.5 pt-4 dark:border-[#232936]">
              <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {step !== 'brand' && !isSearching && (
                    <button
                      type="button"
                      onClick={handleBackStep}
                      aria-label="Quay lại bước trước"
                      className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  )}
                  <div className="min-w-0">
                    <h2
                      id="vehicle-picker-title"
                      className="text-base font-bold text-slate-950 sm:text-lg dark:text-white"
                    >
                      {isAddMode
                        ? 'Thêm xe mới vào Garage'
                        : 'Chọn dòng xe & đời xe chính hãng'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Ưu tiên đời mới nhất (2027, 2026...) • Đối chiếu Honda VN &amp; Yamaha VN
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng bộ chọn xe"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-2xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* 3-Step Visual Breadcrumb */}
              {step !== 'custom' && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStep('brand');
                    }}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 font-semibold transition-colors cursor-pointer ${
                      step === 'brand' && !isSearching
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0E121A] dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-numeric">1.</span>
                    <span>{selectedBrand ?? 'Hãng xe'}</span>
                  </button>

                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />

                  <button
                    type="button"
                    disabled={!selectedBrand}
                    onClick={() => {
                      setSearch('');
                      if (selectedBrand) setStep('model');
                    }}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 font-semibold transition-colors ${
                      step === 'model' && !isSearching
                        ? 'bg-teal-500 text-slate-950 cursor-pointer'
                        : selectedBrand
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0E121A] dark:text-slate-300 cursor-pointer'
                          : 'bg-slate-100/50 text-slate-400 dark:bg-[#0E121A]/50 dark:text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-numeric">2.</span>
                    <span>{selectedModelGroup ?? 'Dòng xe'}</span>
                  </button>

                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />

                  <span
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-2.5 font-semibold ${
                      step === 'year' && !isSearching
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-slate-100/50 text-slate-400 dark:bg-[#0E121A]/50 dark:text-slate-600'
                    }`}
                  >
                    <span className="font-numeric">3.</span>
                    <span>Đời xe</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStep('custom');
                    }}
                    className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>Xe khác</span>
                  </button>
                </div>
              )}

              {/* Quick Global Search Bar */}
              {step !== 'custom' && (
                <div className="relative mt-2.5">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm nhanh theo dòng xe hoặc năm (VD: SH Mode 2027, Vision 2019, Grande...)"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#0B0D12] dark:text-slate-100"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {step === 'custom' ? (
                <form
                  id="custom-vehicle-form"
                  onSubmit={handleSaveCustomVehicle}
                  className="space-y-4"
                >
                  <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3.5 text-xs text-sky-900 dark:text-sky-100">
                    <div className="flex items-center gap-2 font-semibold">
                      <SlidersHorizontal className="h-4 w-4 text-sky-500" />
                      <span>Xe khác (Tự nhập thông số)</span>
                    </div>
                    <p className="mt-1 text-sky-800/85 dark:text-sky-200/80">
                      Dành cho các dòng xe chưa có trong danh mục (Suzuki, Piaggio, SYM, xe đời cũ...). Hệ thống vẫn tự sinh lịch bảo dưỡng khớp đúng cấu tạo xe.
                    </p>
                  </div>

                  {customError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                      {customError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Hãng xe
                      </span>
                      <input
                        type="text"
                        value={customBrand}
                        onChange={(e) => setCustomBrand(e.target.value)}
                        placeholder="VD: Suzuki, Piaggio, SYM..."
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Tên dòng xe <span className="text-rose-500">*</span>
                      </span>
                      <input
                        type="text"
                        required
                        value={customModel}
                        onChange={(e) => {
                          setCustomModel(e.target.value);
                          setCustomError(null);
                        }}
                        placeholder="VD: Vespa Sprint 125, Satria F150..."
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Loại xe (quyết định lịch bảo dưỡng)
                      </span>
                      <div className="mt-1 grid grid-cols-3 gap-1.5">
                        {(['scooter', 'underbone', 'manual'] as VehicleType[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => handleCustomTypeChange(t)}
                            className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                              customType === t
                                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                            }`}
                          >
                            {getVehicleTypeLabel(t)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Hệ thống làm mát
                      </span>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomCooling('liquid')}
                          className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                            customCooling === 'liquid'
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                          }`}
                        >
                          Dung dịch (két nước)
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomCooling('air')}
                          className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                            customCooling === 'air'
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
                        value={customOdo}
                        onChange={(e) => setCustomOdo(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Bình xăng (lít)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={customTank}
                        onChange={(e) => setCustomTank(e.target.value)}
                        placeholder="VD: 5,0"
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
                        value={customEngineOil}
                        onChange={(e) => setCustomEngineOil(e.target.value)}
                        placeholder="VD: 800"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>

                    {customType === 'scooter' && (
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Nhớt láp (ml)
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={customGearOil}
                          onChange={(e) => setCustomGearOil(e.target.value)}
                          placeholder="VD: 120"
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
                        value={customLitersPer100}
                        onChange={(e) => setCustomLitersPer100(e.target.value)}
                        placeholder="VD: 2,10"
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
                        value={customOilSpec}
                        onChange={(e) => setCustomOilSpec(e.target.value)}
                        placeholder="JASO MB / MA2"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Đời xe / Năm sản xuất
                      </span>
                      <input
                        type="text"
                        value={customYear}
                        onChange={(e) => setCustomYear(e.target.value)}
                        placeholder="VD: 2024"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Biển số (tùy chọn)
                      </span>
                      <input
                        type="text"
                        value={customPlate}
                        onChange={(e) => setCustomPlate(e.target.value)}
                        placeholder="VD: 59-X3 123.45"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  </div>
                </form>
              ) : isSearching ? (
                /* Global Search Results across all brands & years */
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Tìm thấy{' '}
                    <strong className="font-numeric text-slate-800 dark:text-slate-200">
                      {globalSearchResults.length}
                    </strong>{' '}
                    đời xe khớp từ khóa (sắp xếp từ mới nhất → cũ hơn):
                  </p>
                  {globalSearchResults.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      Không tìm thấy mẫu xe khớp từ khóa.{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setStep('custom');
                        }}
                        className="font-semibold text-sky-600 underline dark:text-sky-400 cursor-pointer"
                      >
                        Chuyển sang Xe khác (Tự nhập)
                      </button>
                    </div>
                  ) : (
                    globalSearchResults.map((spec) => renderGenerationCard(spec))
                  )}
                </div>
              ) : step === 'brand' ? (
                /* STEP 1: CHOOSE BRAND */
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Bước 1 / 3 — Chọn hãng xe
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {brandsSummary.map((b) => (
                      <button
                        key={b.brand}
                        type="button"
                        onClick={() => handleChooseBrand(b.brand)}
                        className="group flex min-h-[104px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 text-left transition-all hover:border-teal-500/60 hover:bg-teal-500/5 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-teal-400/50 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                              {b.brand}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {b.modelCount} dòng xe • {b.generationCount} mốc đời xe
                            </p>
                          </div>
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200 transition-colors group-hover:bg-teal-500 group-hover:text-slate-950 dark:bg-[#141821] dark:text-slate-300 dark:ring-slate-800">
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 font-numeric text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <Sparkles className="h-3 w-3" />
                            Mới nhất đến đời {b.latestYear}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Custom Vehicle Entry Card */}
                  <button
                    type="button"
                    onClick={() => setStep('custom')}
                    className="flex min-h-[76px] w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-sky-500/40 bg-sky-500/6 p-4 text-left transition-colors hover:border-sky-500 hover:bg-sky-500/12 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                        <SlidersHorizontal className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                          Xe khác (Tự nhập thông số)
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          Suzuki, Piaggio, SYM, xe nhập khẩu hoặc tự khai báo dung tích xăng / nhớt
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  </button>
                </div>
              ) : step === 'model' && selectedBrand ? (
                /* STEP 2: CHOOSE MODEL FAMILY */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Bước 2 / 3 — Chọn dòng xe {selectedBrand}
                    </p>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'all', label: 'Tất cả' },
                          { id: 'scooter', label: 'Xe ga' },
                          { id: 'underbone', label: 'Xe số' },
                          { id: 'manual', label: 'Côn tay' },
                        ] as { id: TypeFilter; label: string }[]
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTypeFilter(t.id)}
                          className={`min-h-[34px] rounded-xl px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            typeFilter === t.id
                              ? 'bg-teal-500 text-slate-950'
                              : 'bg-slate-100 text-slate-600 dark:bg-[#0E121A] dark:text-slate-300'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {modelFamilies.map((fam) => {
                      const oldest = fam.generations[fam.generations.length - 1];
                      const spanText =
                        fam.generations.length > 1
                          ? `${fam.generations.length} mốc đời (${fam.latestYearLabel} → ${oldest.yearLabel})`
                          : `1 mốc đời (${fam.latestYearLabel})`;

                      return (
                        <button
                          key={fam.modelGroup}
                          type="button"
                          onClick={() => handleChooseModelGroup(fam.modelGroup)}
                          className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 text-left transition-all hover:border-teal-500/60 hover:bg-teal-500/5 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-teal-400/50 cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                                  {fam.brand} {fam.modelGroup}
                                </h3>
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-numeric text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  Mới nhất {fam.latestYear}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {spanText}
                              </p>
                            </div>
                            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-500" />
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {getVehicleTypeLabel(fam.type)}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200/80 dark:bg-[#141821] dark:text-slate-300 dark:ring-slate-800">
                              {fam.coolingType === 'liquid' ? (
                                <>
                                  <Thermometer className="h-3 w-3 text-sky-500" />
                                  Dung dịch
                                </>
                              ) : (
                                <>
                                  <Wind className="h-3 w-3 text-slate-400" />
                                  Không khí
                                </>
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : step === 'year' && selectedFamily ? (
                /* STEP 3: CHOOSE MODEL YEAR (NEWEST -> OLDEST) */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Bước 3 / 3 — Chọn đời xe {selectedFamily.brand} {selectedFamily.modelGroup}
                    </p>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-[#0E121A] dark:text-slate-400">
                      {selectedFamily.has2027
                        ? 'Đã có bản 2027 chính hãng'
                        : `Mới nhất đời ${selectedFamily.latestYear} (chưa ra mắt 2027)`}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {selectedFamily.generations.map((spec) => renderGenerationCard(spec))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Sticky Footer Action */}
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-[#232936] dark:bg-[#10141C]">
              {step === 'custom' ? (
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('brand')}
                    className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    form="custom-vehicle-form"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 px-5 text-xs font-bold text-slate-950 shadow-md transition-opacity hover:opacity-95 cursor-pointer"
                  >
                    <Bike className="h-4 w-4" />
                    <span>Lưu xe tự nhập</span>
                  </button>
                </div>
              ) : (step === 'year' || isSearching) && selectedSpec ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={overrideName}
                      onChange={(e) => setOverrideName(e.target.value)}
                      placeholder="Tên hiển thị"
                      aria-label="Tên hiển thị xe"
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                    <input
                      type="text"
                      value={overridePlate}
                      onChange={(e) => setOverridePlate(e.target.value)}
                      placeholder="Biển số (tùy chọn)"
                      aria-label="Biển số xe"
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={overrideOdo}
                      onChange={(e) => setOverrideOdo(e.target.value)}
                      placeholder="ODO hiện tại (km)"
                      aria-label="ODO hiện tại"
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 font-numeric text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tự nạp{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {selectedSpec.defaultSchedules.length} hạng mục
                      </strong>{' '}
                      khớp {getVehicleTypeLabel(selectedSpec.type).toLowerCase()} (
                      {selectedSpec.coolingType === 'liquid'
                        ? 'có nước làm mát'
                        : 'làm mát không khí'}
                      ).
                    </p>
                    <button
                      type="button"
                      onClick={handleApplySelectedSpec}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 px-5 text-xs font-bold text-slate-950 shadow-md transition-opacity hover:opacity-95 cursor-pointer"
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>
                        {isAddMode ? 'Thêm' : 'Áp dụng'} {selectedSpec.model}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  {step === 'brand'
                    ? 'Chọn Hãng xe để xem danh sách dòng xe và phân tách từng đời xe'
                    : 'Chọn một dòng xe để xem các mốc đời từ mới nhất (2027, 2026...) đến đời cũ hơn'}
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

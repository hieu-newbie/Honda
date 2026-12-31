import {
  Bike,
  Droplets,
  ExternalLink,
  FileText,
  Fuel,
  Gauge,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { Vehicle } from '../../types/motodash';
import {
  formatDateVi,
  formatKmPerL,
  formatLiters,
  getVehicleTypeLabel,
} from '../../utils/format';

interface VehicleSpecsCardProps {
  vehicle: Vehicle;
  onChangeVehicle: () => void;
  compact?: boolean;
}

function formatMl(ml: number | null): string {
  if (ml === null || !Number.isFinite(ml)) return 'Chưa có thông số';
  return `${new Intl.NumberFormat('vi-VN').format(ml)} ml`;
}

function formatConsumption100Km(val?: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return `${new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val)} L/100km`;
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Nguồn hãng';
  }
}

export function VehicleSpecsCard({
  vehicle,
  onChangeVehicle,
  compact = false,
}: VehicleSpecsCardProps) {
  const isScooter = vehicle.type === 'scooter';
  const isLiquid = vehicle.coolingType === 'liquid';
  const isVerified = Boolean(vehicle.sourceUrl && vehicle.verifiedDate);

  const gearOilDisplay = isScooter
    ? vehicle.gearOilMl !== null
      ? formatMl(vehicle.gearOilMl)
      : 'Chưa có thông số'
    : 'Không áp dụng (xích tải)';

  return (
    <section
      aria-label="Đặc tính kỹ thuật xe"
      className="moto-card rounded-3xl p-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 ring-1 ring-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:ring-sky-400/25">
            <Bike className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-950 sm:text-base dark:text-white">
                Đặc tính xe — {vehicle.brand} {vehicle.model}
              </h3>
              {vehicle.badge && (
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/12 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                  <Sparkles className="h-2.5 w-2.5" />
                  <span>{vehicle.badge}</span>
                </span>
              )}
              {isVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Chính hãng</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <span>Tự nhập</span>
                </span>
              )}
            </div>
            {vehicle.diffTag && (
              <div className="mt-1">
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200">
                  {vehicle.diffTag}
                </span>
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{vehicle.yearVersion}</span>
              <span>•</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {getVehicleTypeLabel(vehicle.type)}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                {isLiquid ? (
                  <>
                    <Thermometer className="h-3.5 w-3.5 text-sky-500" />
                    <span>Làm mát dung dịch</span>
                  </>
                ) : (
                  <>
                    <Wind className="h-3.5 w-3.5 text-teal-500" />
                    <span>Làm mát không khí</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onChangeVehicle}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-teal-700 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:text-teal-300 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Đổi dòng xe</span>
        </button>
      </div>

      {/* Telemetry Specs Grid */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {/* Fuel Tank */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-[#0F131C]/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Fuel className="h-3.5 w-3.5 text-teal-500" />
            <span>Bình xăng</span>
          </div>
          <p className="mt-1.5 font-numeric text-base font-bold text-slate-950 dark:text-white">
            {vehicle.fuelTankLiters !== null ? formatLiters(vehicle.fuelTankLiters) : 'Chưa rõ'}
          </p>
        </div>

        {/* Engine Oil */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-[#0F131C]/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Droplets className="h-3.5 w-3.5 text-amber-500" />
            <span>Nhớt máy định kỳ</span>
          </div>
          <p className="mt-1.5 font-numeric text-base font-bold text-slate-950 dark:text-white">
            {formatMl(vehicle.engineOilMl)}
          </p>
        </div>

        {/* Gear Oil */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-[#0F131C]/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            <span>Nhớt láp</span>
          </div>
          <p
            className={`mt-1.5 font-semibold ${
              isScooter && vehicle.gearOilMl !== null
                ? 'font-numeric text-base font-bold text-slate-950 dark:text-white'
                : 'text-xs leading-snug text-slate-600 dark:text-slate-300'
            }`}
          >
            {gearOilDisplay}
          </p>
        </div>

        {/* Benchmark Fuel Economy */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-[#0F131C]/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Gauge className="h-3.5 w-3.5 text-emerald-500" />
            <span>Tiêu hao chuẩn</span>
          </div>
          <p className="mt-1.5 font-numeric text-base font-bold text-teal-600 dark:text-teal-300">
            {vehicle.benchmarkKmPerL !== null ? formatKmPerL(vehicle.benchmarkKmPerL) : 'Chưa rõ'}
          </p>
          {vehicle.fuelConsumptionPer100Km !== null &&
            vehicle.fuelConsumptionPer100Km !== undefined && (
              <p className="font-numeric text-[10px] text-slate-500 dark:text-slate-400">
                ({formatConsumption100Km(vehicle.fuelConsumptionPer100Km)})
              </p>
            )}
        </div>

        {/* Oil Standard */}
        <div className="col-span-2 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3 sm:col-span-2 lg:col-span-1 dark:border-slate-800 dark:bg-[#0F131C]/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
            <span>Chuẩn nhớt</span>
          </div>
          <p className="mt-1.5 text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
            {vehicle.oilSpec ?? 'Chưa rõ thông số'}
          </p>
        </div>
      </div>

      {/* Notes + Source Links */}
      {!compact && vehicle.specNotes && (
        <p className="mt-3 rounded-xl border border-slate-200/70 bg-slate-50/60 px-3.5 py-2 text-xs leading-relaxed text-slate-600 dark:border-slate-800/80 dark:bg-[#0D1119] dark:text-slate-400">
          {vehicle.specNotes}
        </p>
      )}

      {(vehicle.sourceUrl || vehicle.manualUrl) && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/75 pt-3 text-xs dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {vehicle.sourceUrl && (
              <a
                href={vehicle.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-teal-500/10 px-3 py-1 font-medium text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Nguồn hãng ({getHostname(vehicle.sourceUrl)})</span>
              </a>
            )}
            {vehicle.manualUrl && (
              <a
                href={vehicle.manualUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-sky-500/10 px-3 py-1 font-medium text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Sách HDSD chính thức (PDF)</span>
              </a>
            )}
          </div>
          {vehicle.verifiedDate && (
            <span className="font-numeric text-[11px] text-slate-500 dark:text-slate-400">
              Đối chiếu: {formatDateVi(vehicle.verifiedDate)}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

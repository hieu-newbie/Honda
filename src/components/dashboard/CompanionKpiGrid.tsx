import { Gauge, Wallet, Activity, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatKmPerL, formatVnd, formatVndPerKm } from '../../utils/format';

interface CompanionKpiGridProps {
  avgKmPerL: number | null;
  latestKmPerL: number | null;
  monthFuelCost: number;
  monthMaintenanceCost: number;
  monthTotalCost: number;
  operatingCostPerKm: number | null;
  overdueCount: number;
  warningCount: number;
  onJumpToMaintenance: () => void;
}

export function CompanionKpiGrid({
  avgKmPerL,
  latestKmPerL,
  monthFuelCost,
  monthMaintenanceCost,
  monthTotalCost,
  operatingCostPerKm,
  overdueCount,
  warningCount,
  onJumpToMaintenance,
}: CompanionKpiGridProps) {
  const attentionCount = overdueCount + warningCount;
  const kmDelta =
    avgKmPerL !== null && latestKmPerL !== null
      ? Number((latestKmPerL - avgKmPerL).toFixed(1))
      : null;

  return (
    <section
      aria-label="Chỉ số vận hành cốt lõi"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
    >
      {/* KPI 1: Average Fuel Efficiency */}
      <article className="moto-card flex flex-col justify-between rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tiêu hao nhiên liệu TB
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-300">
            <Gauge className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-3">
          <p className="font-numeric text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {avgKmPerL !== null ? formatKmPerL(avgKmPerL) : '—'}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {latestKmPerL !== null ? (
              <>
                <span className="text-slate-500 dark:text-slate-400">
                  Lần gần nhất:{' '}
                  <strong className="font-numeric text-slate-800 dark:text-slate-200">
                    {formatKmPerL(latestKmPerL)}
                  </strong>
                </span>
                {kmDelta !== null && Math.abs(kmDelta) >= 0.1 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-numeric text-[11px] font-semibold ${
                      kmDelta > 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {kmDelta > 0 ? `+${kmDelta.toString().replace('.', ',')}` : kmDelta.toString().replace('.', ',')}
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Cần tối thiểu 2 lần đổ đầy bình
              </span>
            )}
          </div>
        </div>
      </article>

      {/* KPI 2: Total Monthly Cost (Fuel + Maintenance) */}
      <article className="moto-card flex flex-col justify-between rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tổng chi phí nuôi xe tháng này
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
            <Wallet className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-3">
          <p className="font-numeric text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {formatVnd(monthTotalCost)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal-500" />
              Xăng:{' '}
              <strong className="font-numeric text-slate-800 dark:text-slate-200">
                {formatVnd(monthFuelCost)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Bảo dưỡng:{' '}
              <strong className="font-numeric text-slate-800 dark:text-slate-200">
                {formatVnd(monthMaintenanceCost)}
              </strong>
            </span>
          </div>
        </div>
      </article>

      {/* KPI 3: Operating Cost / km & Due Maintenance Count */}
      <article className="moto-card flex flex-col justify-between rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Chi phí vận hành &amp; Bảo dưỡng
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-500/12 text-slate-600 dark:text-slate-300">
            <Activity className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-3">
          <p className="font-numeric text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {operatingCostPerKm !== null ? formatVndPerKm(operatingCostPerKm) : '—'}
          </p>
          <div className="mt-2">
            <button
              type="button"
              onClick={onJumpToMaintenance}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-85 cursor-pointer ${
                overdueCount > 0
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : warningCount > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {attentionCount > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {overdueCount > 0 && `${overdueCount} quá hạn`}
                    {overdueCount > 0 && warningCount > 0 && ' • '}
                    {warningCount > 0 && `${warningCount} sắp đến hạn`}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Mọi hạng mục đều ổn định</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}

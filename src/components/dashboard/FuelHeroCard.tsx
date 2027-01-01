import { Fuel, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { motion } from 'framer-motion';
import type { FuelSummaryStats, FuelTimeRange } from '../../types/motodash';
import { formatLiters, formatPercent, formatVnd } from '../../utils/format';

interface FuelHeroCardProps {
  stats: FuelSummaryStats;
  range: FuelTimeRange;
  onRangeChange: (range: FuelTimeRange) => void;
}

const RANGE_OPTIONS: { value: FuelTimeRange; label: string }[] = [
  { value: 'month', label: 'Tháng này' },
  { value: 'year', label: 'Năm nay' },
  { value: 'all', label: 'Tất cả' },
];

export function FuelHeroCard({ stats, range, onRangeChange }: FuelHeroCardProps) {
  const hasCurrentMonthData =
    stats.currentMonthFillCount > 0 && stats.currentMonthFuelCost > 0;
  const momPct = hasCurrentMonthData ? stats.monthOverMonthPct : null;
  const isUp = momPct !== null && momPct > 0.05;
  const isDown = momPct !== null && momPct < -0.05;

  return (
    <section
      aria-label="Tổng tiền đổ xăng"
      className="fuel-hero-card rounded-3xl p-5 sm:p-6"
    >
      {/* Top Row: Title + Quick Filter */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-600 ring-1 ring-teal-500/30 dark:bg-teal-400/15 dark:text-teal-300 dark:ring-teal-400/25">
            <Fuel className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="whitespace-nowrap text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Tổng tiền đổ xăng
              </h2>
              <span className="whitespace-nowrap rounded-full border border-teal-500/25 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300">
                Chỉ tính nhiên liệu
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tách biệt hoàn toàn với chi phí bảo dưỡng &amp; sửa chữa
            </p>
          </div>
        </div>

        {/* Segmented Range Filter */}
        <div
          role="tablist"
          aria-label="Lọc thời gian đổ xăng"
          className="grid grid-cols-3 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1 dark:border-slate-700/70 dark:bg-[#0E121A]"
        >
          {RANGE_OPTIONS.map((option) => {
            const active = range === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onRangeChange(option.value)}
                className={`relative min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="fuel-range-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-[#1E2736] dark:ring-teal-400/30"
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Focal Value */}
      <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <motion.p
          key={`cost-${range}-${stats.totalCost}`}
          initial={{ opacity: 0.4, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="font-numeric text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white"
        >
          {formatVnd(stats.totalCost)}
        </motion.p>
        <span className="text-xl font-light text-slate-300 dark:text-slate-600">•</span>
        <motion.p
          key={`liters-${range}-${stats.totalLiters}`}
          initial={{ opacity: 0.4, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="font-numeric text-xl font-semibold text-teal-600 sm:text-2xl dark:text-teal-300"
        >
          {formatLiters(stats.totalLiters)}
        </motion.p>
        <span className="ml-auto inline-flex rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1 font-numeric text-xs font-medium text-slate-600 dark:border-slate-700/70 dark:bg-slate-800/60 dark:text-slate-300">
          {stats.fillCount} lần đổ
        </span>
      </div>

      {/* Secondary Metrics Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-4 sm:grid-cols-2 dark:border-slate-700/60">
        {/* Average per fill */}
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/70 bg-white/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0F131C]/75">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Trung bình mỗi lần đổ
            </p>
            <p className="mt-0.5 font-numeric text-base font-semibold text-slate-900 dark:text-slate-100">
              {stats.fillCount > 0 ? `${formatVnd(stats.avgCostPerFill)}/lần` : '—'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Đơn giá TB</p>
            <p className="font-numeric text-xs font-medium text-slate-700 dark:text-slate-300">
              {stats.avgPricePerLiter > 0 ? `${formatVnd(stats.avgPricePerLiter)}/L` : '—'}
            </p>
          </div>
        </div>

        {/* Month-over-month comparison */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-white/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0F131C]/75">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              So với tháng trước
            </p>
            {!hasCurrentMonthData ? (
              <p className="mt-0.5 inline-flex items-center gap-1 rounded-lg bg-slate-500/12 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700/50 dark:text-slate-300">
                <Minus className="h-3 w-3 shrink-0 text-slate-400" />
                <span>Chưa có dữ liệu tháng này</span>
              </p>
            ) : momPct !== null ? (
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-numeric text-sm font-semibold ${
                    isDown
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : isUp
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isDown ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : isUp ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <Minus className="h-3.5 w-3.5" />
                  )}
                  {formatPercent(momPct)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isDown ? 'tiết kiệm hơn' : isUp ? 'tăng chi' : 'ổn định'}
                </span>
              </div>
            ) : (
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                Chưa có dữ liệu tháng trước
              </p>
            )}
          </div>
          {stats.prevMonthFuelCost > 0 && (
            <div className="shrink-0 text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Tháng trước</p>
              <p className="font-numeric text-xs font-medium text-slate-700 dark:text-slate-300">
                {formatVnd(stats.prevMonthFuelCost)}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

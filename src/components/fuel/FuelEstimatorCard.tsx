import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Calculator,
  Fuel,
  Gauge,
  Plus,
  Route,
  Wallet,
} from 'lucide-react';
import type {
  FuelGradeKey,
  FuelRegion,
  QuickFuelPrefill,
  Vehicle,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  getFuelGradeLabel,
  getFuelRegionLabel,
  resolveActiveFuelPrice,
} from '../../utils/fuelPricing';
import {
  formatKm,
  formatKmPerL,
  formatLiters,
  formatVnd,
} from '../../utils/format';

interface FuelEstimatorCardProps {
  vehicle: Vehicle;
  actualAvgKmPerL: number | null;
  onLogEstimatedFuel: (prefill: QuickFuelPrefill) => void;
}

type EstimatorMode = 'gauge' | 'budget';

const GAUGE_PRESETS = [
  { pct: 10, label: 'Sắp cạn', sub: '~10%' },
  { pct: 25, label: 'Còn 1/4', sub: '25%' },
  { pct: 50, label: 'Còn 1/2', sub: '50%' },
  { pct: 75, label: 'Còn 3/4', sub: '75%' },
];

const BUDGET_PRESETS = [50000, 70000, 100000];

export function FuelEstimatorCard({
  vehicle,
  actualAvgKmPerL,
  onLogEstimatedFuel,
}: FuelEstimatorCardProps) {
  const fuelPrices = useMotoStore((s) => s.fuelPrices);
  const overrides = useMotoStore((s) => s.fuelPriceManualOverrides);

  const [mode, setMode] = useState<EstimatorMode>('gauge');
  const [remainingPct, setRemainingPct] = useState<number>(25);
  const [budgetVnd, setBudgetVnd] = useState<number>(70000);
  const [budgetInput, setBudgetInput] = useState<string>('70000');

  const grade: FuelGradeKey = vehicle.defaultFuelGrade ?? 'RON_95_III';
  const region: FuelRegion = vehicle.defaultFuelRegion ?? 'zone1';
  const { price: unitPrice } = resolveActiveFuelPrice({
    table: fuelPrices,
    overrides,
    grade,
    region,
  });

  const tankLiters = vehicle.fuelTankLiters;
  const effectiveKmPerL = actualAvgKmPerL ?? vehicle.benchmarkKmPerL;
  const kmPerLSourceLabel =
    actualAvgKmPerL !== null
      ? `tiêu hao thực tế (${formatKmPerL(actualAvgKmPerL)})`
      : vehicle.benchmarkKmPerL !== null
        ? `chuẩn hãng (${formatKmPerL(vehicle.benchmarkKmPerL)})`
        : null;

  // Mode 1 calculations (Gauge remaining %)
  const litersToFull =
    tankLiters !== null
      ? Number(((tankLiters * (100 - remainingPct)) / 100).toFixed(2))
      : null;
  const costToFull =
    litersToFull !== null ? Math.round(litersToFull * unitPrice) : null;
  const fullRangeKm =
    tankLiters !== null && effectiveKmPerL !== null
      ? Math.round(tankLiters * effectiveKmPerL)
      : null;
  const addedRangeKm =
    litersToFull !== null && effectiveKmPerL !== null
      ? Math.round(litersToFull * effectiveKmPerL)
      : null;

  // Mode 2 calculations (Budget VND)
  const litersFromBudget =
    budgetVnd > 0 && unitPrice > 0
      ? Number((budgetVnd / unitPrice).toFixed(2))
      : 0;
  const tankSharePct =
    tankLiters !== null && tankLiters > 0
      ? Math.round((litersFromBudget / tankLiters) * 100)
      : null;
  const exceedsTank =
    tankLiters !== null && litersFromBudget > tankLiters + 0.01;
  const maxFullCost =
    tankLiters !== null ? Math.round(tankLiters * unitPrice) : null;
  const budgetRangeKm =
    effectiveKmPerL !== null
      ? Math.round(litersFromBudget * effectiveKmPerL)
      : null;

  const handleBudgetInputChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setBudgetInput(digits);
    const num = Number(digits);
    setBudgetVnd(Number.isFinite(num) ? num : 0);
  };

  const handleSelectBudgetPreset = (amount: number) => {
    setBudgetVnd(amount);
    setBudgetInput(String(amount));
  };

  return (
    <section
      aria-label="Dự tính đổ xăng"
      className="moto-card rounded-3xl p-5"
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 ring-1 ring-sky-500/25 dark:bg-sky-400/15 dark:text-sky-300">
            <Calculator className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-950 sm:text-base dark:text-white">
              Dự tính đổ xăng
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bình{' '}
              <strong className="font-numeric text-slate-700 dark:text-slate-200">
                {tankLiters !== null ? formatLiters(tankLiters) : 'chưa khai báo'}
              </strong>{' '}
              • {getFuelGradeLabel(grade)} ({getFuelRegionLabel(region)}):{' '}
              <strong className="whitespace-nowrap font-numeric text-teal-600 dark:text-teal-300">
                {formatVnd(unitPrice)}/L
              </strong>
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Chế độ dự tính đổ xăng"
          className="grid grid-cols-2 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1 dark:border-slate-700/70 dark:bg-[#0E121A]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'gauge'}
            onClick={() => setMode('gauge')}
            className={`relative min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'gauge'
                ? 'text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {mode === 'gauge' && (
              <motion.span
                layoutId="estimator-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-[#1E2736] dark:ring-teal-400/30"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5" />
              <span>Theo vạch xăng</span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'budget'}
            onClick={() => setMode('budget')}
            className={`relative min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'budget'
                ? 'text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {mode === 'budget' && (
              <motion.span
                layoutId="estimator-mode-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-[#1E2736] dark:ring-sky-400/30"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" />
              <span>Theo số tiền</span>
            </span>
          </button>
        </div>
      </div>

      {/* MODE 1: BY REMAINING FUEL GAUGE */}
      {mode === 'gauge' ? (
        <div className="mt-4 space-y-4">
          {tankLiters === null ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Xe hiện tại chưa có thông số dung tích bình xăng. Hãy chọn dòng xe chính hãng hoặc nhập dung tích bình để ước tính theo vạch xăng.
            </div>
          ) : (
            <>
              {/* Quick Gauge Presets */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GAUGE_PRESETS.map((preset) => {
                  const active = remainingPct === preset.pct;
                  return (
                    <button
                      key={preset.pct}
                      type="button"
                      onClick={() => setRemainingPct(preset.pct)}
                      className={`flex min-h-[46px] flex-col items-center justify-center rounded-2xl border px-2 py-1.5 transition-all cursor-pointer ${
                        active
                          ? 'border-teal-500 bg-teal-500/14 text-teal-800 ring-1 ring-teal-500/30 dark:text-teal-200'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{preset.label}</span>
                      <span className="font-numeric text-[10px] opacity-75">
                        {preset.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Precision Fuel Gauge Slider */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-[#0E121A]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    Mức xăng đang còn trong bình
                  </span>
                  <span className="font-numeric font-bold text-slate-900 dark:text-white">
                    {remainingPct}% (~{formatLiters((tankLiters * remainingPct) / 100, true)})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={remainingPct}
                  onChange={(e) => setRemainingPct(Number(e.target.value))}
                  aria-label="Mức xăng còn lại trên đồng hồ"
                  className="mt-2.5 h-2 w-full cursor-pointer accent-teal-500"
                />
                <div className="mt-1 flex justify-between font-numeric text-[10px] text-slate-400">
                  <span>E (0%)</span>
                  <span>1/4</span>
                  <span>1/2</span>
                  <span>3/4</span>
                  <span>F (90%)</span>
                </div>
              </div>

              {/* Mode 1 Result Box */}
              <div className="rounded-2xl border border-teal-500/25 bg-teal-500/8 p-4 dark:bg-teal-500/10">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Cần đổ khoảng{' '}
                      <strong className="font-numeric text-base font-bold text-teal-700 dark:text-teal-300">
                        {formatLiters(litersToFull ?? 0, true)}
                      </strong>{' '}
                      ≈{' '}
                      <strong className="font-numeric text-lg font-bold text-slate-950 dark:text-white">
                        {formatVnd(costToFull ?? 0)}
                      </strong>{' '}
                      để đầy bình
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {fullRangeKm !== null && (
                        <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                          <Route className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                          <span>Đổ đầy đi được khoảng</span>
                          <strong className="whitespace-nowrap font-numeric text-slate-900 dark:text-white">
                            {formatKm(fullRangeKm)}
                          </strong>
                          {addedRangeKm !== null && (
                            <span className="text-slate-500 dark:text-slate-400">
                              (+{formatKm(addedRangeKm)} từ lượng đổ mới)
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    {kmPerLSourceLabel && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Ước tính theo {kmPerLSourceLabel}
                      </p>
                    )}
                  </div>

                  {litersToFull !== null && costToFull !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        onLogEstimatedFuel({
                          liters: litersToFull,
                          totalCost: costToFull,
                          isFullTank: true,
                        })
                      }
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      <Plus className="h-4 w-4 stroke-[2.5]" />
                      <span>Đổ &amp; ghi sổ</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* MODE 2: BY BUDGET AMOUNT (VND) */
        <div className="mt-4 space-y-4">
          {/* Quick Budget Presets + Custom Input */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="grid grid-cols-3 gap-2 sm:w-auto">
              {BUDGET_PRESETS.map((amount) => {
                const active = budgetVnd === amount;
                return (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => handleSelectBudgetPreset(amount)}
                    className={`min-h-[44px] rounded-2xl border px-3 font-numeric text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/15 text-sky-800 ring-1 ring-sky-500/30 dark:text-sky-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-300'
                    }`}
                  >
                    {formatVnd(amount)}
                  </button>
                );
              })}
            </div>

            <div className="relative flex-1">
              <input
                type="text"
                inputMode="numeric"
                value={budgetInput}
                onChange={(e) => handleBudgetInputChange(e.target.value)}
                placeholder="Hoặc nhập số tiền (VD: 80000)"
                aria-label="Số tiền dự định đổ xăng (VNĐ)"
                className="h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-3.5 pr-12 font-numeric text-sm font-semibold text-slate-950 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                VNĐ
              </span>
            </div>
          </div>

          {/* Mode 2 Result Box */}
          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/8 p-4 dark:bg-sky-500/10">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Lượng xăng nhận được
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 font-numeric text-xl font-bold text-teal-600 dark:text-teal-300">
                  <Fuel className="h-4 w-4" />
                  {formatLiters(litersFromBudget, true)}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tỉ lệ dung tích bình
                </p>
                <p
                  className={`mt-0.5 font-numeric text-xl font-bold ${
                    exceedsTank
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-950 dark:text-white'
                  }`}
                >
                  {tankSharePct !== null ? `${tankSharePct}% bình` : '—'}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Quãng đường dự kiến
                </p>
                <p className="mt-0.5 font-numeric text-xl font-bold text-sky-600 dark:text-sky-300">
                  {budgetRangeKm !== null ? `~${formatKm(budgetRangeKm)}` : '—'}
                </p>
              </div>
            </div>

            {/* Visual Tank Fill Bar */}
            {tankSharePct !== null && (
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                  <motion.div
                    initial={false}
                    animate={{ width: `${Math.min(100, Math.max(2, tankSharePct))}%` }}
                    transition={{ duration: 0.25 }}
                    className={`h-full rounded-full ${
                      exceedsTank ? 'bg-rose-500' : 'bg-gradient-to-r from-teal-500 to-sky-500'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Over-capacity warning */}
            {exceedsTank && tankLiters !== null && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <p>
                  Số tiền này tương đương{' '}
                  <strong className="font-numeric">{formatLiters(litersFromBudget, true)}</strong>,{' '}
                  <strong>vượt dung tích bình {formatLiters(tankLiters)}</strong> của xe (dư khoảng{' '}
                  <strong className="font-numeric">
                    {formatLiters(litersFromBudget - tankLiters, true)}
                  </strong>
                  ). Đổ đầy bình tối đa chỉ cần khoảng{' '}
                  <strong className="font-numeric">{formatVnd(maxFullCost ?? 0)}</strong>.
                </p>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {kmPerLSourceLabel
                  ? `Quãng đường tính theo ${kmPerLSourceLabel}`
                  : 'Chưa có mức tiêu hao km/L để ước tính quãng đường'}
              </p>
              <button
                type="button"
                disabled={budgetVnd <= 0 || litersFromBudget <= 0}
                onClick={() =>
                  onLogEstimatedFuel({
                    liters: litersFromBudget,
                    totalCost: budgetVnd,
                    isFullTank: tankSharePct !== null && tankSharePct >= 85,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Đổ {formatVnd(budgetVnd)} &amp; ghi sổ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

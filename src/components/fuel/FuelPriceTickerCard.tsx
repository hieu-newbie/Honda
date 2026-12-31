import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Fuel,
  MapPin,
  RefreshCw,
  RotateCcw,
  WifiOff,
} from 'lucide-react';
import type { FuelGradeKey, FuelRegion, Vehicle } from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  FALLBACK_FUEL_PRICES,
  FUEL_GRADE_OPTIONS,
  FUEL_REGION_OPTIONS,
  formatTimeAgoVi,
  getFuelGradeLabel,
  getFuelRegionLabel,
  resolveActiveFuelPrice,
} from '../../utils/fuelPricing';
import { formatVnd } from '../../utils/format';

interface FuelPriceTickerCardProps {
  vehicle: Vehicle;
}

export function FuelPriceTickerCard({ vehicle }: FuelPriceTickerCardProps) {
  const fuelPrices = useMotoStore((s) => s.fuelPrices);
  const overrides = useMotoStore((s) => s.fuelPriceManualOverrides);
  const status = useMotoStore((s) => s.fuelPriceStatus);
  const fuelPriceError = useMotoStore((s) => s.fuelPriceError);
  const refreshFuelPrices = useMotoStore((s) => s.refreshFuelPrices);
  const setManualFuelPrice = useMotoStore((s) => s.setManualFuelPrice);
  const clearManualFuelPrice = useMotoStore((s) => s.clearManualFuelPrice);
  const updatePrefs = useMotoStore((s) => s.updateActiveVehicleFuelPrefs);

  const [expanded, setExpanded] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [manualInput, setManualInput] = useState('');

  const grade: FuelGradeKey = vehicle.defaultFuelGrade ?? 'RON_95_III';
  const region: FuelRegion = vehicle.defaultFuelRegion ?? 'zone1';
  const table = fuelPrices ?? FALLBACK_FUEL_PRICES;

  const resolved = resolveActiveFuelPrice({
    table: fuelPrices,
    overrides,
    grade,
    region,
  });

  const isLoading = status === 'loading';
  const isFallback = status === 'offline_fallback';

  const startManualEdit = () => {
    setManualInput(String(resolved.price));
    setEditingPrice(true);
    setExpanded(true);
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(manualInput.replace(/[^0-9]/g, ''));
    if (Number.isFinite(numeric) && numeric >= 1000 && numeric <= 200000) {
      setManualFuelPrice(grade, region, numeric);
      setEditingPrice(false);
    }
  };

  return (
    <section
      aria-label="Giá xăng hôm nay"
      className="moto-card overflow-hidden rounded-2xl"
    >
      {/* Compact Ticker Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-300">
            <Fuel className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {getFuelGradeLabel(grade)} ({getFuelRegionLabel(region)}):
              </span>
              <span className="font-numeric text-sm font-bold text-teal-600 sm:text-base dark:text-teal-300">
                {formatVnd(resolved.price)}/L
              </span>
              {resolved.isManualOverride ? (
                <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  Giá tự nhập
                </span>
              ) : isFallback ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  <WifiOff className="h-2.5 w-2.5" />
                  Đang dùng giá lưu gần nhất
                </span>
              ) : table.sourceTier === 'gemini_search_grounding' ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  Đã đồng bộ • Gemini
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  Đã đồng bộ • Petrolimex
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Áp dụng từ <strong className="font-numeric">{table.effectiveDate}</strong>
              {fuelPrices?.fetchedAt ? ` • Đồng bộ ${formatTimeAgoVi(fuelPrices.fetchedAt)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshFuelPrices(true)}
            disabled={isLoading}
            aria-label="Cập nhật giá xăng ngay"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-500/40 hover:text-teal-700 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:text-teal-300 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-teal-500' : ''}`} />
            <span className="hidden sm:inline">
              {isLoading ? 'Đang cập nhật...' : 'Cập nhật giá ngay'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>Bảng giá</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Full Petrolimex Table + Vehicle Fuel Preference + Manual Override */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-slate-200/80 bg-slate-50/70 dark:border-[#232936] dark:bg-[#0E121A]/80"
          >
            <div className="space-y-4 p-4">
              {isFallback && fuelPriceError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                  <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>
                    Không đồng bộ được từ máy chủ: {fuelPriceError}
                  </span>
                </div>
              )}

              {/* Quick Vehicle Fuel Preference */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Loại xăng mặc định cho xe này
                  </p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {FUEL_GRADE_OPTIONS.map((opt) => {
                      const active = grade === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updatePrefs({ defaultFuelGrade: opt.key })}
                          className={`min-h-[40px] rounded-xl border px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#141821] dark:text-slate-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Vùng giá áp dụng
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {FUEL_REGION_OPTIONS.map((opt) => {
                      const active = region === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updatePrefs({ defaultFuelRegion: opt.key })}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#141821] dark:text-slate-400'
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Retail Price Table (3 motorcycle fuels x 2 regions) */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#141821]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="px-3.5 py-2.5 font-semibold">Mặt hàng xăng</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Vùng 1</th>
                      <th className="px-3.5 py-2.5 text-right font-semibold">Vùng 2</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {FUEL_GRADE_OPTIONS.map((opt) => {
                      const item = table.items[opt.key];
                      const isRowActive = grade === opt.key;
                      return (
                        <tr
                          key={opt.key}
                          onClick={() => updatePrefs({ defaultFuelGrade: opt.key })}
                          className={`cursor-pointer transition-colors ${
                            isRowActive
                              ? 'bg-teal-500/8 dark:bg-teal-500/10'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-3.5 py-2.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {opt.label}
                            </span>
                            {item.officialTitle !== opt.label && (
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                Niêm yết: {item.officialTitle}
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-numeric font-semibold ${
                              isRowActive && region === 'zone1'
                                ? 'text-teal-600 dark:text-teal-300'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {formatVnd(item.zone1)}
                          </td>
                          <td
                            className={`px-3.5 py-2.5 text-right font-numeric font-semibold ${
                              isRowActive && region === 'zone2'
                                ? 'text-teal-600 dark:text-teal-300'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {formatVnd(item.zone2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Manual Price Override Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {editingPrice ? (
                  <form
                    onSubmit={handleSaveManual}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="number"
                      min={1000}
                      max={200000}
                      step={10}
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Nhập đ/lít"
                      aria-label="Nhập giá xăng thủ công"
                      className="h-10 w-36 rounded-xl border border-teal-500 bg-white px-3 font-numeric text-xs font-semibold text-slate-900 focus:outline-none dark:bg-[#0B0D12] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-teal-500 px-3 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Lưu giá</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPrice(false)}
                      className="min-h-[40px] rounded-xl px-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={startManualEdit}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-sky-500/50 hover:text-sky-700 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-200 dark:hover:text-sky-300 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Chỉnh giá thủ công</span>
                    </button>
                    {resolved.isManualOverride && (
                      <button
                        type="button"
                        onClick={() => clearManualFuelPrice(grade, region)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-200/80 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Dùng lại giá niêm yết ({formatVnd(resolved.listedPrice)})</span>
                      </button>
                    )}
                  </div>
                )}

                <a
                  href={table.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                >
                  <span>Nguồn: {table.sourceName}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

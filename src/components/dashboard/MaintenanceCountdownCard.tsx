import {
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Clock,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { MaintenanceCountdownItem, Vehicle } from '../../types/motodash';
import { computeMaintenanceDateForecast } from '../../utils/calculator';
import { downloadMaintenanceIcs } from '../../utils/icsExport';
import { formatKm } from '../../utils/format';

interface MaintenanceCountdownCardProps {
  items: MaintenanceCountdownItem[];
  vehicle?: Vehicle;
  avgKmPerDay: number | null;
  onViewAll: () => void;
  onNotify?: (msg: string) => void;
}

const URGENCY_STYLES = {
  overdue: {
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300',
    icon: ShieldAlert,
    iconColor: 'text-rose-500 dark:text-rose-400',
    track: 'bg-rose-500/15 dark:bg-rose-500/15',
  },
  warning: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300',
    icon: Clock,
    iconColor: 'text-amber-500 dark:text-amber-400',
    track: 'bg-amber-500/15 dark:bg-amber-500/15',
  },
  ok: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/30 dark:text-emerald-300',
    icon: CheckCircle2,
    iconColor: 'text-emerald-500 dark:text-emerald-400',
    track: 'bg-slate-200/80 dark:bg-slate-800',
  },
} as const;

export function MaintenanceCountdownCard({
  items,
  vehicle,
  avgKmPerDay,
  onViewAll,
  onNotify,
}: MaintenanceCountdownCardProps) {
  const topThree = items.slice(0, 3);

  const handleExportIcs = (item: MaintenanceCountdownItem) => {
    if (!vehicle) return;
    const forecast = computeMaintenanceDateForecast(item, avgKmPerDay);
    const filename = downloadMaintenanceIcs({
      vehicle,
      item,
      forecast,
      avgKmPerDay,
    });
    onNotify?.(`Đã tải lịch nhắc ${filename} — Mở file để thêm vào Lịch`);
  };

  return (
    <section className="moto-card rounded-3xl p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-500/12 text-slate-700 dark:text-slate-200">
            <Wrench className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Đếm ngược bảo dưỡng
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              3 hạng mục sắp đến hạn nhất
              {avgKmPerDay !== null
                ? ` • TB ${avgKmPerDay.toFixed(1).replace('.', ',')} km/ngày`
                : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-sky-600 transition-colors hover:bg-sky-500/10 dark:text-sky-300 cursor-pointer"
        >
          <span>Xem tất cả</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {topThree.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Chưa có lịch bảo dưỡng nào được bật.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {topThree.map((item, idx) => {
            const style = URGENCY_STYLES[item.urgency];
            const Icon = style.icon;
            const statusText =
              item.urgency === 'overdue'
                ? `Quá hạn ${formatKm(Math.abs(item.remainingKm))}`
                : `Còn ${formatKm(item.remainingKm)}`;
            const forecast = computeMaintenanceDateForecast(item, avgKmPerDay);
            const canExportCalendar =
              Boolean(vehicle) && forecast.status !== 'insufficient_data';

            return (
              <div
                key={item.schedule.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-800 dark:bg-[#0F131C]/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-start gap-1.5">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
                      <h4 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                        {item.schedule.name}
                      </h4>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Chu kỳ {formatKm(item.schedule.intervalKm)} • Hạn mốc{' '}
                      <span className="font-numeric font-medium text-slate-700 dark:text-slate-300">
                        {formatKm(item.nextDueOdo)}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 font-numeric text-[11px] font-semibold ${style.badge}`}
                  >
                    {statusText}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mt-3.5">
                  <div className={`h-2 w-full overflow-hidden rounded-full ${style.track}`}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, item.progressPercent)}%` }}
                      transition={{ duration: 0.55, delay: idx * 0.08, ease: 'easeOut' }}
                      className={`h-full rounded-full ${style.bar}`}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Đã đi{' '}
                      <strong className="font-numeric text-slate-700 dark:text-slate-300">
                        {formatKm(item.usedKm)}
                      </strong>
                    </span>
                    <span className="font-numeric">
                      {Math.round(item.progressPercent)}% chu kỳ
                    </span>
                  </div>

                  {/* Date Forecast + .ics Export */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/75 pt-2.5 dark:border-slate-800/80">
                    <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      {forecast.status === 'predicted' && forecast.predictedDateDisplay ? (
                        <>
                          Dự kiến:{' '}
                          <strong className="font-numeric text-slate-900 dark:text-white">
                            {forecast.predictedDateDisplay}
                          </strong>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            (~{forecast.daysRemaining} ngày nữa)
                          </span>
                        </>
                      ) : forecast.status === 'overdue' ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          Đã quá hạn {formatKm(forecast.overdueKm)}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Cần thêm dữ liệu để dự báo ngày
                        </span>
                      )}
                    </p>

                    {canExportCalendar && (
                      <button
                        type="button"
                        onClick={() => handleExportIcs(item)}
                        title="Thêm vào Lịch (.ics)"
                        aria-label={`Thêm lịch nhắc ${item.schedule.name} (.ics)`}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        <span>Lịch</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Edit2,
  Gauge,
  Plus,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  MaintenanceCategory,
  MaintenanceCountdownItem,
  MaintenanceSchedule,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import { computeMaintenanceCountdowns } from '../../utils/calculations';
import {
  computeAverageKmPerDay,
  computeMaintenanceDateForecast,
} from '../../utils/calculator';
import { downloadMaintenanceIcs } from '../../utils/icsExport';
import { formatDateVi, formatKm } from '../../utils/format';
import { VehicleSpecsCard } from '../vehicle/VehicleSpecsCard';

const STYLE_MAP = {
  overdue: {
    bar: 'bg-rose-500',
    badge:
      'bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300',
    icon: ShieldAlert,
    iconColor: 'text-rose-500 dark:text-rose-400',
  },
  warning: {
    bar: 'bg-amber-500',
    badge:
      'bg-amber-500/15 text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300',
    icon: Clock,
    iconColor: 'text-amber-500 dark:text-amber-400',
  },
  ok: {
    bar: 'bg-emerald-500',
    badge:
      'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/30 dark:text-emerald-300',
    icon: CheckCircle2,
    iconColor: 'text-emerald-500 dark:text-emerald-400',
  },
} as const;

const CATEGORY_OPTIONS: { value: MaintenanceCategory; label: string }[] = [
  { value: 'oil', label: 'Dầu nhớt' },
  { value: 'drivetrain', label: 'Truyền động (Nồi / Sên)' },
  { value: 'filter', label: 'Lọc gió / Lọc dầu' },
  { value: 'cooling', label: 'Làm mát' },
  { value: 'spark', label: 'Bugi / Đánh lửa' },
  { value: 'brake', label: 'Phanh / Lốp' },
  { value: 'tire', label: 'Lốp xe' },
  { value: 'other', label: 'Hạng mục khác' },
];

interface MaintenanceViewProps {
  onOpenVehiclePicker: () => void;
  onLogScheduleDone: (scheduleId: string) => void;
  onNotify?: (msg: string) => void;
}

export function MaintenanceView({
  onOpenVehiclePicker,
  onLogScheduleDone,
  onNotify,
}: MaintenanceViewProps) {
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const allFuelLogs = useMotoStore((s) => s.fuelLogs);
  const allMaintenanceLogs = useMotoStore((s) => s.maintenanceLogs);
  const addSchedule = useMotoStore((s) => s.addMaintenanceSchedule);
  const updateSchedule = useMotoStore((s) => s.updateMaintenanceSchedule);
  const toggleSchedule = useMotoStore((s) => s.toggleMaintenanceSchedule);
  const deleteSchedule = useMotoStore((s) => s.deleteMaintenanceSchedule);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] =
    useState<MaintenanceSchedule | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>('other');
  const [intervalKmStr, setIntervalKmStr] = useState('4000');
  const [lastDoneOdoStr, setLastDoneOdoStr] = useState('0');
  const [lastDoneDate, setLastDoneDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  const ridingPace = useMemo(() => {
    if (!activeVehicle) return null;
    const vFuel = allFuelLogs.filter((l) => l.vehicleId === activeVehicle.id);
    const vMaint = allMaintenanceLogs.filter(
      (l) => l.vehicleId === activeVehicle.id
    );
    return computeAverageKmPerDay(vFuel, vMaint);
  }, [activeVehicle, allFuelLogs, allMaintenanceLogs]);

  const handleExportIcs = (item: MaintenanceCountdownItem) => {
    if (!activeVehicle) return;
    const forecast = computeMaintenanceDateForecast(
      item,
      ridingPace?.avgKmPerDay ?? null
    );
    const filename = downloadMaintenanceIcs({
      vehicle: activeVehicle,
      item,
      forecast,
      avgKmPerDay: ridingPace?.avgKmPerDay ?? null,
    });
    onNotify?.(`Đã tải lịch nhắc ${filename} — Mở file để lưu vào Lịch`);
  };

  const enabledCountdowns = useMemo(
    () =>
      computeMaintenanceCountdowns(
        activeVehicle?.schedules ?? [],
        activeVehicle?.currentOdo ?? 0
      ),
    [activeVehicle?.schedules, activeVehicle?.currentOdo]
  );

  const disabledSchedules = useMemo(
    () => (activeVehicle?.schedules ?? []).filter((s) => !s.enabled),
    [activeVehicle?.schedules]
  );

  const openAddModal = () => {
    setEditingSchedule(null);
    setName('');
    setCategory('other');
    setIntervalKmStr('5000');
    setLastDoneOdoStr(String(activeVehicle?.currentOdo ?? 0));
    setLastDoneDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setFormError(null);
    setConfirmDeleteId(null);
    setModalOpen(true);
  };

  const openEditModal = (sch: MaintenanceSchedule) => {
    setEditingSchedule(sch);
    setName(sch.name);
    setCategory(sch.category);
    setIntervalKmStr(String(sch.intervalKm));
    setLastDoneOdoStr(String(sch.lastDoneOdo));
    setLastDoneDate(sch.lastDoneDate);
    setNotes(sch.notes ?? '');
    setFormError(null);
    setConfirmDeleteId(null);
    setModalOpen(true);
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const intervalKm = Number(intervalKmStr.replace(/[^0-9]/g, ''));
    const lastDoneOdo = Number(lastDoneOdoStr.replace(/[^0-9]/g, ''));

    if (!cleanName) {
      setFormError('Vui lòng nhập tên hạng mục bảo dưỡng.');
      return;
    }
    if (!Number.isFinite(intervalKm) || intervalKm < 100) {
      setFormError('Chu kỳ km phải từ 100 km trở lên.');
      return;
    }
    if (!Number.isFinite(lastDoneOdo) || lastDoneOdo < 0) {
      setFormError('Mốc ODO lần cuối không hợp lệ.');
      return;
    }

    if (editingSchedule) {
      updateSchedule(editingSchedule.id, {
        name: cleanName,
        category,
        intervalKm: Math.round(intervalKm),
        lastDoneOdo: Math.round(lastDoneOdo),
        lastDoneDate: lastDoneDate || new Date().toISOString().slice(0, 10),
        notes: notes.trim() || undefined,
      });
      onNotify?.(`Đã cập nhật chu kỳ: ${cleanName}`);
    } else {
      addSchedule({
        name: cleanName,
        category,
        intervalKm: Math.round(intervalKm),
        lastDoneOdo: Math.round(lastDoneOdo),
        lastDoneDate: lastDoneDate || new Date().toISOString().slice(0, 10),
        enabled: true,
        notes: notes.trim() || undefined,
      });
      onNotify?.(`Đã thêm hạng mục bảo dưỡng: ${cleanName}`);
    }

    setModalOpen(false);
  };

  const handleDeleteEditingSchedule = () => {
    if (!editingSchedule) return;
    if (confirmDeleteId !== editingSchedule.id) {
      setConfirmDeleteId(editingSchedule.id);
      return;
    }
    deleteSchedule(editingSchedule.id);
    onNotify?.(`Đã xóa hạng mục: ${editingSchedule.name}`);
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {activeVehicle && (
        <VehicleSpecsCard
          vehicle={activeVehicle}
          onChangeVehicle={onOpenVehiclePicker}
        />
      )}

      {/* Header Bar + Add New Schedule CTA */}
      <div className="moto-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Lịch bảo dưỡng định kỳ — {activeVehicle?.name}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            ODO hiện tại:{' '}
            <strong className="font-numeric text-sky-600 dark:text-sky-300">
              {formatKm(activeVehicle?.currentOdo ?? 0)}
            </strong>{' '}
            • Đang bật{' '}
            <strong className="font-numeric">{enabledCountdowns.length}</strong> /{' '}
            <span className="font-numeric">
              {activeVehicle?.schedules.length ?? 0}
            </span>{' '}
            hạng mục
            {ridingPace !== null && (
              <>
                {' '}
                • Tốc độ chạy TB:{' '}
                <strong className="font-numeric text-teal-600 dark:text-teal-300">
                  {ridingPace.avgKmPerDay.toFixed(1).replace('.', ',')} km/ngày
                </strong>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Thêm hạng mục</span>
        </button>
      </div>

      {/* Active Schedules Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {enabledCountdowns.map((item) => {
          const st = STYLE_MAP[item.urgency];
          const Icon = st.icon;
          const badgeText =
            item.urgency === 'overdue'
              ? `Quá hạn ${formatKm(Math.abs(item.remainingKm))}`
              : `Còn ${formatKm(item.remainingKm)}`;
          const forecast = computeMaintenanceDateForecast(
            item,
            ridingPace?.avgKmPerDay ?? null
          );
          const canExportCalendar =
            Boolean(activeVehicle) && forecast.status !== 'insufficient_data';

          return (
            <article key={item.schedule.id} className="moto-card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${st.iconColor}`} />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {item.schedule.name}
                    </h3>
                    <p className="mt-0.5 font-numeric text-[11px] text-slate-500 dark:text-slate-400">
                      Chu kỳ mỗi {formatKm(item.schedule.intervalKm)}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 font-numeric text-[11px] font-semibold ${st.badge}`}
                >
                  {badgeText}
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, item.progressPercent)}%` }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                  className={`h-full rounded-full ${st.bar}`}
                />
              </div>

              {/* Date Forecast + Add to Calendar (.ics) */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/75 bg-slate-50/75 px-3 py-2 dark:border-slate-800 dark:bg-[#0E121A]">
                <p className="text-xs text-slate-600 dark:text-slate-300">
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
                    aria-label={`Thêm vào Lịch: ${item.schedule.name}`}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/12 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Thêm vào Lịch</span>
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 font-numeric">
                  <Gauge className="h-3 w-3" />
                  Lần cuối: {formatKm(item.schedule.lastDoneOdo)} → Hạn{' '}
                  {formatKm(item.nextDueOdo)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {formatDateVi(item.schedule.lastDoneDate)}
                </span>
              </div>

              {item.schedule.notes && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {item.schedule.notes}
                </p>
              )}

              {/* Action bar: Log done / Edit cycle / Toggle switch */}
              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-200/75 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLogScheduleDone(item.schedule.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-500/12 px-3 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Ghi nhận đã làm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item.schedule)}
                    aria-label={`Sửa chu kỳ ${item.schedule.name}`}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:border-teal-500/40 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-300 cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Sửa</span>
                  </button>
                </div>

                {/* Accessible Enable/Disable Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.schedule.enabled}
                  aria-label={`Bật hoặc tắt theo dõi ${item.schedule.name}`}
                  onClick={() => toggleSchedule(item.schedule.id)}
                  className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-teal-500 transition-colors cursor-pointer"
                >
                  <span className="inline-block h-5 w-5 translate-x-6 rounded-full bg-white shadow-sm transition-transform" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Disabled Schedules Section */}
      {disabledSchedules.length > 0 && (
        <section className="space-y-2.5 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Hạng mục đang tạm tắt ({disabledSchedules.length})
          </h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {disabledSchedules.map((sch) => (
              <div
                key={sch.id}
                className="moto-card flex items-center justify-between gap-3 rounded-2xl p-3.5 opacity-70"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {sch.name}
                  </p>
                  <p className="font-numeric text-[11px] text-slate-500 dark:text-slate-400">
                    Chu kỳ {formatKm(sch.intervalKm)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(sch)}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    aria-label={`Sửa ${sch.name}`}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={false}
                    aria-label={`Bật lại theo dõi ${sch.name}`}
                    onClick={() => toggleSchedule(sch.id)}
                    className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-slate-300 transition-colors dark:bg-slate-700 cursor-pointer"
                  >
                    <span className="inline-block h-5 w-5 translate-x-1 rounded-full bg-white shadow-sm transition-transform" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Schedule Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-modal-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 36 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="relative z-10 w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-3xl dark:border-[#232936] dark:bg-[#141821]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="schedule-modal-title"
                  className="text-base font-bold text-slate-950 dark:text-white"
                >
                  {editingSchedule
                    ? 'Chỉnh sửa hạng mục bảo dưỡng'
                    : 'Thêm hạng mục bảo dưỡng mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Đóng"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSchedule} className="mt-4 space-y-3.5">
                {formError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {formError}
                  </div>
                )}

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tên hạng mục <span className="text-rose-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="VD: Vệ sinh kim phun FI, Thay dầu phanh..."
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nhóm hạng mục
                    </span>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as MaintenanceCategory)
                      }
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Chu kỳ lặp lại (km)
                    </span>
                    <input
                      type="number"
                      min={100}
                      step={100}
                      value={intervalKmStr}
                      onChange={(e) => setIntervalKmStr(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ODO lần làm gần nhất
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={lastDoneOdoStr}
                      onChange={(e) => setLastDoneOdoStr(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Ngày làm gần nhất
                    </span>
                    <input
                      type="date"
                      value={lastDoneDate}
                      onChange={(e) => setLastDoneDate(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ghi chú (tùy chọn)
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="VD: Dùng nhớt tổng hợp, kiểm tra định kỳ..."
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 pt-2">
                  {editingSchedule ? (
                    <button
                      type="button"
                      onClick={handleDeleteEditingSchedule}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        confirmDeleteId === editingSchedule.id
                          ? 'bg-rose-500 text-white'
                          : 'border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirmDeleteId === editingSchedule.id
                          ? 'Bấm lần nữa để xóa'
                          : 'Xóa mục'}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                      <span>Lưu thay đổi</span>
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

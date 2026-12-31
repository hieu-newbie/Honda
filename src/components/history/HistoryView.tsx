import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  Edit2,
  Fuel,
  Gauge,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { FuelLog, MaintenanceLog } from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  formatDateVi,
  formatKm,
  formatLiters,
  formatVnd,
} from '../../utils/format';
import { ImageLightboxModal } from './ImageLightboxModal';

type HistoryFilter = 'all' | 'fuel' | 'maintenance';

interface UnifiedHistoryItem {
  id: string;
  kind: 'fuel' | 'maintenance';
  date: string;
  odo: number;
  title: string;
  subtitle: string;
  amount: number;
  liters?: number;
  badge: string;
  note?: string;
  imageId?: string;
  rawFuel?: FuelLog;
  rawMaintenance?: MaintenanceLog;
}

interface HistoryViewProps {
  onEditFuel: (log: FuelLog) => void;
  onEditMaintenance: (log: MaintenanceLog) => void;
  onOpenNewEntry: (tab: 'fuel' | 'maintenance') => void;
  onDeleted?: (message: string) => void;
}

export function HistoryView({
  onEditFuel,
  onEditMaintenance,
  onOpenNewEntry,
  onDeleted,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UnifiedHistoryItem | null>(
    null
  );
  const [lightboxItem, setLightboxItem] = useState<{
    imageId: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const fuelLogs = useMotoStore((s) => s.fuelLogs);
  const maintenanceLogs = useMotoStore((s) => s.maintenanceLogs);
  const deleteFuelLog = useMotoStore((s) => s.deleteFuelLog);
  const deleteMaintenanceLog = useMotoStore((s) => s.deleteMaintenanceLog);

  const allVehicleItems = useMemo<UnifiedHistoryItem[]>(() => {
    const fuels: UnifiedHistoryItem[] = fuelLogs
      .filter((l) => l.vehicleId === activeVehicleId)
      .map((l) => ({
        id: l.id,
        kind: 'fuel',
        date: l.date,
        odo: l.odo,
        title: `Đổ xăng ${formatLiters(l.liters, true)}`,
        subtitle: `${l.fuelGrade ?? 'Xăng'} • ${formatVnd(l.pricePerLiter)}/L`,
        amount: l.totalCost,
        liters: l.liters,
        badge: l.isFullTank ? 'Đầy bình' : 'Đổ lẻ',
        note: l.note,
        imageId: l.imageId,
        rawFuel: l,
      }));

    const maints: UnifiedHistoryItem[] = maintenanceLogs
      .filter((l) => l.vehicleId === activeVehicleId)
      .map((l) => ({
        id: l.id,
        kind: 'maintenance',
        date: l.date,
        odo: l.odo,
        title: l.title,
        subtitle: l.location ?? 'Bảo dưỡng / Sửa chữa',
        amount: l.cost,
        badge: l.scheduleId ? 'Định kỳ' : 'Sửa chữa',
        note: l.note,
        imageId: l.imageId,
        rawMaintenance: l,
      }));

    return [...fuels, ...maints].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.odo !== a.odo) return b.odo - a.odo;
      return b.id.localeCompare(a.id);
    });
  }, [activeVehicleId, fuelLogs, maintenanceLogs]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allVehicleItems.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.subtitle} ${item.badge} ${item.note ?? ''} ${formatDateVi(item.date)}`
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allVehicleItems, filter, searchQuery]);

  // Summary Bar stats when filtering Fuel (matches current filter + search keyword)
  const fuelSummaryBar = useMemo(() => {
    if (filter !== 'fuel') return null;
    const count = filteredItems.length;
    const totalLiters = filteredItems.reduce(
      (sum, item) => sum + (item.liters ?? 0),
      0
    );
    const totalCost = filteredItems.reduce((sum, item) => sum + item.amount, 0);
    return {
      count,
      totalLiters: Number(totalLiters.toFixed(2)),
      totalCost,
    };
  }, [filter, filteredItems]);

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'fuel') {
      deleteFuelLog(pendingDelete.id);
      onDeleted?.('Đã xóa bản ghi đổ xăng và cập nhật lại KPI & ODO');
    } else {
      deleteMaintenanceLog(pendingDelete.id);
      onDeleted?.('Đã xóa bản ghi bảo dưỡng và tính lại thống kê');
    }
    setPendingDelete(null);
  };

  const filterOptions: { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'fuel', label: 'Đổ xăng' },
    { value: 'maintenance', label: 'Bảo dưỡng' },
  ];

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="moto-card space-y-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            {filterOptions.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFilter(opt.value)}
                  className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? opt.value === 'maintenance'
                        ? 'bg-sky-500 text-slate-950 shadow-sm'
                        : 'bg-teal-500 text-slate-950 shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <span className="font-numeric text-xs text-slate-500 dark:text-slate-400">
            {filteredItems.length} bản ghi
          </span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo ghi chú, hạng mục, loại xăng, tiệm sửa..."
            aria-label="Tìm kiếm lịch sử"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700/80 dark:bg-[#0B0D12] dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Fuel Summary Bar (visible when filtering Fuel) */}
      <AnimatePresence initial={false}>
        {fuelSummaryBar && (
          <motion.section
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            aria-label="Tóm tắt lịch sử đổ xăng"
            className="rounded-2xl border border-teal-500/30 bg-teal-500/8 p-4 dark:border-teal-400/25 dark:bg-teal-500/10"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-200">
                <Fuel className="h-3.5 w-3.5" />
                Tóm tắt đổ xăng theo bộ lọc hiện tại
              </span>
              {searchQuery.trim() && (
                <span className="rounded-md bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                  Từ khóa: “{searchQuery.trim()}”
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-white/80 px-3 py-2 dark:bg-[#0E121A]/80">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Số lần đổ
                </p>
                <p className="mt-0.5 font-numeric text-base font-bold text-slate-950 dark:text-white">
                  {fuelSummaryBar.count} lần
                </p>
              </div>
              <div className="rounded-xl bg-white/80 px-3 py-2 dark:bg-[#0E121A]/80">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tổng số lít
                </p>
                <p className="mt-0.5 font-numeric text-base font-bold text-teal-600 dark:text-teal-300">
                  {formatLiters(fuelSummaryBar.totalLiters, true)}
                </p>
              </div>
              <div className="rounded-xl bg-white/80 px-3 py-2 dark:bg-[#0E121A]/80">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tổng tiền xăng
                </p>
                <p className="mt-0.5 font-numeric text-sm font-bold text-slate-950 sm:text-base dark:text-white">
                  {formatVnd(fuelSummaryBar.totalCost)}
                </p>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Records List or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="moto-card flex flex-col items-center justify-center rounded-3xl px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {filter === 'maintenance' ? (
              <Wrench className="h-5 w-5" />
            ) : (
              <Fuel className="h-5 w-5" />
            )}
          </span>
          <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
            {searchQuery.trim()
              ? 'Không tìm thấy bản ghi khớp từ khóa'
              : 'Chưa có lịch sử ghi nhận nào'}
          </h3>
          <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? 'Hãy thử xóa từ khóa tìm kiếm hoặc đổi bộ lọc.'
              : 'Bắt đầu ghi lại lần đổ xăng hoặc bảo dưỡng đầu tiên cho chiếc xe này.'}
          </p>
          {searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 min-h-[44px] rounded-xl bg-slate-200 px-4 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Xóa từ khóa tìm kiếm
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onOpenNewEntry(filter === 'maintenance' ? 'maintenance' : 'fuel')
              }
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500 px-4 text-xs font-bold text-slate-950 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Ghi nhận ngay</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const isFuel = item.kind === 'fuel';
            return (
              <article
                key={item.id}
                className="moto-card rounded-2xl p-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isFuel
                          ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300'
                          : 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                      }`}
                    >
                      {isFuel ? (
                        <Fuel className="h-4 w-4" />
                      ) : (
                        <Wrench className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h3>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isFuel
                              ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                              : 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDateVi(item.date)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-numeric">
                          <Gauge className="h-3 w-3" />
                          {formatKm(item.odo)}
                        </span>
                      </div>
                      {item.note && (
                        <p className="mt-1.5 text-xs italic text-slate-500 dark:text-slate-400">
                          “{item.note}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="whitespace-nowrap font-numeric text-sm font-bold text-slate-950 dark:text-white">
                      {formatVnd(item.amount)}
                    </p>
                    <div className="flex items-center gap-1">
                      {item.imageId && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxItem({
                              imageId: item.imageId!,
                              title: item.title,
                              subtitle: `${formatDateVi(item.date)} • ${formatKm(item.odo)} • ${formatVnd(item.amount)}`,
                            })
                          }
                          aria-label={`Xem ảnh hóa đơn: ${item.title}`}
                          title="Xem ảnh hóa đơn / ODO"
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-teal-500/35 bg-teal-500/12 text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300 cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (isFuel && item.rawFuel) {
                            onEditFuel(item.rawFuel);
                          } else if (!isFuel && item.rawMaintenance) {
                            onEditMaintenance(item.rawMaintenance);
                          }
                        }}
                        aria-label={`Sửa ${item.title}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-sky-500/40 hover:text-sky-600 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-300 dark:hover:text-sky-300 cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(item)}
                        aria-label={`Xóa ${item.title}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:border-slate-800 dark:bg-[#0E121A] dark:text-slate-300 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {pendingDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-log-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingDelete(null)}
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
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="delete-log-title"
                    className="text-base font-bold text-slate-950 dark:text-white"
                  >
                    Xác nhận xóa bản ghi?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Bạn sắp xóa <strong>{pendingDelete.title}</strong> ({formatDateVi(pendingDelete.date)} •{' '}
                    <span className="font-numeric font-semibold">{formatVnd(pendingDelete.amount)}</span>). Toàn bộ KPI, tổng tiền xăng, biểu đồ và ODO sẽ tự tính lại ngay.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="min-h-[44px] rounded-xl bg-rose-500 px-4 text-xs font-bold text-white shadow-sm hover:bg-rose-600 cursor-pointer"
                >
                  Xác nhận xóa
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Receipt / ODO Fullscreen Lightbox */}
      <ImageLightboxModal
        imageId={lightboxItem?.imageId ?? null}
        title={lightboxItem?.title}
        subtitle={lightboxItem?.subtitle}
        onClose={() => setLightboxItem(null)}
      />
    </div>
  );
}

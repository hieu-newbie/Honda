import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Check,
  Fuel,
  Plus,
  RefreshCw,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useMotoStore } from '../../store/useMotoStore';
import { formatKm, getVehicleTypeLabel } from '../../utils/format';

interface VehicleGarageModalProps {
  open: boolean;
  onClose: () => void;
  onAddNewVehicle: () => void;
  onReplaceActiveVehicle: () => void;
  onNotify?: (msg: string) => void;
}

export function VehicleGarageModal({
  open,
  onClose,
  onAddNewVehicle,
  onReplaceActiveVehicle,
  onNotify,
}: VehicleGarageModalProps) {
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const fuelLogs = useMotoStore((s) => s.fuelLogs);
  const maintenanceLogs = useMotoStore((s) => s.maintenanceLogs);
  const setActiveVehicle = useMotoStore((s) => s.setActiveVehicle);
  const deleteVehicle = useMotoStore((s) => s.deleteVehicle);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSelectVehicle = (id: string, name: string) => {
    setActiveVehicle(id);
    setConfirmDeleteId(null);
    onNotify?.(`Đã chuyển sang xe: ${name}`);
    onClose();
  };

  const handleDeleteVehicle = (id: string, name: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    deleteVehicle(id);
    setConfirmDeleteId(null);
    onNotify?.(`Đã xóa xe khỏi Garage: ${name}`);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="garage-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setConfirmDeleteId(null);
              onClose();
            }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-[#232936] dark:bg-[#141821]"
          >
            {/* Header */}
            <div className="shrink-0 border-b border-slate-200/80 px-5 pb-3.5 pt-4 dark:border-[#232936]">
              <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="garage-modal-title"
                    className="text-base font-bold text-slate-950 dark:text-white"
                  >
                    Garage của tôi ({vehicles.length} xe)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chuyển đổi nhanh giữa các xe — dữ liệu xăng &amp; bảo dưỡng tách biệt hoàn toàn
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onClose();
                  }}
                  aria-label="Đóng Garage"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Vehicle List */}
            <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
              {vehicles.map((v) => {
                const isActive = v.id === activeVehicleId;
                const vFuelCount = fuelLogs.filter(
                  (l) => l.vehicleId === v.id
                ).length;
                const vMaintCount = maintenanceLogs.filter(
                  (l) => l.vehicleId === v.id
                ).length;
                const isConfirming = confirmDeleteId === v.id;

                return (
                  <div
                    key={v.id}
                    className={`rounded-2xl border p-3.5 transition-all ${
                      isActive
                        ? 'border-teal-500 bg-teal-500/8 ring-1 ring-teal-500/30 dark:border-teal-400/70 dark:bg-teal-500/10'
                        : 'border-slate-200/90 bg-slate-50/70 hover:border-slate-300 dark:border-[#232936] dark:bg-[#0E121A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectVehicle(v.id, v.name)}
                        className="flex flex-1 items-start gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            isActive
                              ? 'bg-teal-500 text-slate-950'
                              : 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                          }`}
                        >
                          <Bike className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-sm font-bold text-slate-950 dark:text-white">
                              {v.name}
                            </h3>
                            {isActive && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                                Đang xem
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {getVehicleTypeLabel(v.type)}
                            {v.plateNumber ? ` • ${v.plateNumber}` : ''} • ODO{' '}
                            <strong className="font-numeric text-slate-700 dark:text-slate-200">
                              {formatKm(v.currentOdo)}
                            </strong>
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-numeric">
                              <Fuel className="h-3 w-3 text-teal-500" />
                              {vFuelCount} lần xăng
                            </span>
                            <span className="inline-flex items-center gap-1 font-numeric">
                              <Wrench className="h-3 w-3 text-sky-500" />
                              {vMaintCount} bảo dưỡng
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Actions */}
                      <div className="flex shrink-0 items-center gap-1">
                        {isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onReplaceActiveVehicle();
                            }}
                            aria-label="Đổi mẫu xe đang chọn"
                            title="Đổi dòng xe / đời xe"
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-teal-500/40 hover:text-teal-700 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-300 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {vehicles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteVehicle(v.id, v.name)}
                            aria-label={`Xóa xe ${v.name}`}
                            className={`flex min-h-[38px] items-center justify-center rounded-xl px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                              isConfirming
                                ? 'bg-rose-500 text-white'
                                : 'border border-slate-200 bg-white text-slate-500 hover:border-rose-500/40 hover:text-rose-500 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-400'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {isConfirming && <span className="ml-1">Xóa?</span>}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer: Add New Vehicle */}
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-[#232936] dark:bg-[#10141C]">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  onClose();
                  onAddNewVehicle();
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-sky-500 text-sm font-bold text-slate-950 shadow-md transition-opacity hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.6]" />
                <span>Thêm xe mới vào Garage</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

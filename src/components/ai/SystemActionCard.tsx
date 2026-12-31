import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Check,
  CheckCircle2,
  Edit3,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  FuelGradeKey,
  FuelRegion,
  MotoAiActionProposal,
  Vehicle,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import { formatDateVi, formatKm, formatLiters, formatVnd } from '../../utils/format';

interface SystemActionCardProps {
  proposal: MotoAiActionProposal;
  vehicle: Vehicle;
  actionStatus: 'saved' | 'dismissed' | null;
  onMarkApplied: () => void;
  onDismiss: () => void;
  onNotify?: (msg: string) => void;
}

function toNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/[^\d.,-]/g, '');
    if (!cleaned) return null;
    const normalized = /^\d{1,3}(\.\d{3})+$/.test(cleaned)
      ? cleaned.replace(/\./g, '')
      : cleaned.replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toIsoDate(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function normalizeFuelGrade(val: unknown): FuelGradeKey | null {
  if (typeof val !== 'string') return null;
  const u = val.trim().toUpperCase();
  if (u === 'RON_95_V' || u.includes('95-V') || u.includes('95 V')) {
    return 'RON_95_V';
  }
  if (u === 'RON_95_III' || u.includes('95-III') || u.includes('95 III') || u === 'RON 95') {
    return 'RON_95_III';
  }
  if (u === 'E5_RON_92_II' || u.includes('92') || u.includes('E5')) {
    return 'E5_RON_92_II';
  }
  return null;
}

function normalizeFuelRegion(val: unknown): FuelRegion | null {
  if (val === 1 || val === '1') return 'zone1';
  if (val === 2 || val === '2') return 'zone2';
  if (typeof val !== 'string') return null;
  const l = val.trim().toLowerCase();
  if (l === 'zone1' || l.includes('vùng 1') || l.includes('vung 1')) {
    return 'zone1';
  }
  if (l === 'zone2' || l.includes('vùng 2') || l.includes('vung 2')) {
    return 'zone2';
  }
  return null;
}

export function SystemActionCard({
  proposal,
  vehicle,
  actionStatus,
  onMarkApplied,
  onDismiss,
  onNotify,
}: SystemActionCardProps) {
  const fuelLogs = useMotoStore((s) => s.fuelLogs);
  const maintenanceLogs = useMotoStore((s) => s.maintenanceLogs);
  const updateActiveVehicleSpecs = useMotoStore(
    (s) => s.updateActiveVehicleSpecs
  );
  const updateActiveVehicleFuelPrefs = useMotoStore(
    (s) => s.updateActiveVehicleFuelPrefs
  );
  const updateMaintenanceSchedule = useMotoStore(
    (s) => s.updateMaintenanceSchedule
  );
  const updateFuelLog = useMotoStore((s) => s.updateFuelLog);
  const updateMaintenanceLog = useMotoStore((s) => s.updateMaintenanceLog);
  const deleteFuelLog = useMotoStore((s) => s.deleteFuelLog);
  const deleteMaintenanceLog = useMotoStore((s) => s.deleteMaintenanceLog);

  const [applyError, setApplyError] = useState<string | null>(null);

  const isApplied = actionStatus === 'saved';
  const isDelete = proposal.actionType === 'delete_log';

  // Verify target exists right now in Zustand (before applying)
  const targetLookup = useMemo(() => {
    if (proposal.actionType === 'update_vehicle') {
      return { exists: true, targetLabel: vehicle.name };
    }
    if (proposal.actionType === 'update_schedule') {
      const sch = vehicle.schedules.find((s) => s.id === proposal.targetId);
      return {
        exists: Boolean(sch),
        targetLabel: sch ? sch.name : null,
      };
    }
    if (proposal.logCategory === 'fuel') {
      const log = fuelLogs.find(
        (l) => l.id === proposal.targetId && l.vehicleId === vehicle.id
      );
      return {
        exists: Boolean(log),
        targetLabel: log
          ? `Đổ xăng ${formatDateVi(log.date)} • ${formatVnd(log.totalCost)} (${formatLiters(log.liters, true)} • ${formatKm(log.odo)})`
          : null,
      };
    }
    if (proposal.logCategory === 'maintenance') {
      const log = maintenanceLogs.find(
        (l) => l.id === proposal.targetId && l.vehicleId === vehicle.id
      );
      return {
        exists: Boolean(log),
        targetLabel: log
          ? `${log.title} (${formatDateVi(log.date)} • ${formatVnd(log.cost)} • ${formatKm(log.odo)})`
          : null,
      };
    }
    return { exists: false, targetLabel: null };
  }, [proposal, vehicle, fuelLogs, maintenanceLogs]);

  // Fallback diff rows if model didn't populate `changes[]`
  const displayChanges = useMemo(() => {
    if (proposal.changes.length > 0) return proposal.changes;
    if (isDelete && targetLookup.targetLabel) {
      return [
        {
          field: 'record',
          label: 'Bản ghi sẽ xóa',
          oldValue: targetLookup.targetLabel,
          newValue: 'Xóa vĩnh viễn',
        },
      ];
    }
    return Object.entries(proposal.payload).map(([k, v]) => ({
      field: k,
      label: k,
      oldValue: 'Giá trị cũ',
      newValue: String(v ?? 'null'),
    }));
  }, [proposal, isDelete, targetLookup.targetLabel]);

  if (actionStatus === 'dismissed') {
    return null;
  }

  const handleApply = () => {
    if (isApplied) return;
    setApplyError(null);

    if (!targetLookup.exists) {
      setApplyError(
        'Mục cần chỉnh sửa không còn tồn tại trên xe hiện tại (có thể đã bị xóa hoặc đổi xe khác).'
      );
      return;
    }

    const p = proposal.payload;

    try {
      if (proposal.actionType === 'update_vehicle') {
        const nextName =
          typeof p.name === 'string' && p.name.trim()
            ? p.name.trim()
            : vehicle.name;
        const rawPlate = p.plateNumber ?? p.plate;
        const nextPlate =
          typeof rawPlate === 'string'
            ? rawPlate.trim() || undefined
            : vehicle.plateNumber;
        const parsedOdo = toNumber(p.currentOdo);
        const nextOdo =
          parsedOdo !== null && parsedOdo >= 0
            ? Math.round(parsedOdo)
            : vehicle.currentOdo;

        const parsedTank =
          p.fuelTankLiters === null ? null : toNumber(p.fuelTankLiters);
        const nextTank =
          'fuelTankLiters' in p
            ? parsedTank !== null && parsedTank > 0
              ? parsedTank
              : null
            : vehicle.fuelTankLiters;

        const hasEngineOil = 'engineOilMl' in p || 'engineOilChangeMl' in p;
        const rawEngineOil = p.engineOilMl ?? p.engineOilChangeMl;
        const parsedEngineOil =
          rawEngineOil === null ? null : toNumber(rawEngineOil);
        const nextEngineOil = hasEngineOil
          ? parsedEngineOil !== null && parsedEngineOil > 0
            ? Math.round(parsedEngineOil)
            : null
          : vehicle.engineOilMl;

        const hasGearOil = 'gearOilMl' in p || 'gearOilChangeMl' in p;
        const rawGearOil = p.gearOilMl ?? p.gearOilChangeMl;
        const parsedGearOil = rawGearOil === null ? null : toNumber(rawGearOil);
        const nextGearOil =
          vehicle.type !== 'scooter'
            ? null
            : hasGearOil
              ? parsedGearOil !== null && parsedGearOil > 0
                ? Math.round(parsedGearOil)
                : null
              : vehicle.gearOilMl;

        const nextOilSpec =
          'oilSpec' in p
            ? typeof p.oilSpec === 'string' && p.oilSpec.trim()
              ? p.oilSpec.trim()
              : null
            : vehicle.oilSpec;

        const parsedBench =
          p.benchmarkKmPerL === null ? null : toNumber(p.benchmarkKmPerL);
        const nextBench =
          'benchmarkKmPerL' in p
            ? parsedBench !== null && parsedBench > 0
              ? Number(parsedBench.toFixed(1))
              : null
            : vehicle.benchmarkKmPerL;

        updateActiveVehicleSpecs({
          name: nextName,
          brand: vehicle.brand,
          model: vehicle.model,
          yearVersion: vehicle.yearVersion,
          plateNumber: nextPlate,
          type: vehicle.type,
          coolingType: vehicle.coolingType,
          currentOdo: nextOdo,
          fuelTankLiters: nextTank,
          engineOilMl: nextEngineOil,
          gearOilMl: nextGearOil,
          oilSpec: nextOilSpec,
          fuelConsumptionPer100Km: vehicle.fuelConsumptionPer100Km ?? null,
          benchmarkKmPerL: nextBench,
        });

        const nextFuelGrade = normalizeFuelGrade(
          p.defaultFuelGrade ?? p.fuelType
        );
        const nextFuelRegion = normalizeFuelRegion(
          p.defaultFuelRegion ?? p.fuelRegion
        );
        if (nextFuelGrade || nextFuelRegion) {
          updateActiveVehicleFuelPrefs({
            ...(nextFuelGrade ? { defaultFuelGrade: nextFuelGrade } : {}),
            ...(nextFuelRegion ? { defaultFuelRegion: nextFuelRegion } : {}),
          });
        }

        onMarkApplied();
        onNotify?.(`Đã áp dụng: ${proposal.summary}`);
        return;
      }

      if (proposal.actionType === 'update_schedule' && proposal.targetId) {
        const patch: Partial<{
          name: string;
          intervalKm: number;
          lastDoneOdo: number;
          lastDoneDate: string;
          enabled: boolean;
          notes: string;
        }> = {};

        if (typeof p.name === 'string' && p.name.trim()) {
          patch.name = p.name.trim();
        }
        const intervalKm = toNumber(p.intervalKm);
        if (intervalKm !== null && intervalKm > 0) {
          patch.intervalKm = Math.round(intervalKm);
        }
        const lastDoneOdo = toNumber(p.lastDoneOdo);
        if (lastDoneOdo !== null && lastDoneOdo >= 0) {
          patch.lastDoneOdo = Math.round(lastDoneOdo);
        }
        const lastDoneDate = toIsoDate(p.lastDoneDate);
        if (lastDoneDate) {
          patch.lastDoneDate = lastDoneDate;
        }
        if (typeof p.enabled === 'boolean') {
          patch.enabled = p.enabled;
        }
        if (typeof p.notes === 'string') {
          patch.notes = p.notes.trim();
        }

        if (Object.keys(patch).length === 0) {
          setApplyError('Không có trường hợp lệ để cập nhật hạng mục bảo dưỡng.');
          return;
        }

        updateMaintenanceSchedule(proposal.targetId, patch);
        onMarkApplied();
        onNotify?.(`Đã cập nhật lịch bảo dưỡng: ${proposal.summary}`);
        return;
      }

      if (proposal.actionType === 'update_log' && proposal.targetId) {
        if (proposal.logCategory === 'fuel') {
          const existing = fuelLogs.find(
            (l) => l.id === proposal.targetId && l.vehicleId === vehicle.id
          );
          if (!existing) {
            setApplyError('Không tìm thấy bản ghi đổ xăng để cập nhật.');
            return;
          }

          const nextDate = toIsoDate(p.date) ?? existing.date;
          const parsedOdo = toNumber(p.odo);
          const nextOdo =
            parsedOdo !== null && parsedOdo > 0
              ? Math.round(parsedOdo)
              : existing.odo;

          const parsedPrice = toNumber(p.pricePerLiter);
          const nextPrice =
            parsedPrice !== null && parsedPrice >= 1000
              ? Math.round(parsedPrice)
              : existing.pricePerLiter;

          const parsedCost = toNumber(p.totalCost ?? p.cost);
          const parsedLiters = toNumber(p.liters);

          let nextTotalCost =
            parsedCost !== null && parsedCost > 0
              ? Math.round(parsedCost)
              : existing.totalCost;
          let nextLiters =
            parsedLiters !== null && parsedLiters > 0
              ? Number(parsedLiters.toFixed(2))
              : existing.liters;

          // Keep totalCost / liters / pricePerLiter mathematically synchronized
          if (parsedCost !== null && parsedLiters === null && nextPrice > 0) {
            nextLiters = Number((nextTotalCost / nextPrice).toFixed(2));
          } else if (
            parsedLiters !== null &&
            parsedCost === null &&
            nextPrice > 0
          ) {
            nextTotalCost = Math.round(nextLiters * nextPrice);
          }

          const nextIsFullTank =
            typeof p.isFullTank === 'boolean'
              ? p.isFullTank
              : existing.isFullTank;
          const nextNote =
            'note' in p
              ? typeof p.note === 'string' && p.note.trim()
                ? p.note.trim()
                : undefined
              : existing.note;

          updateFuelLog(existing.id, {
            date: nextDate,
            odo: nextOdo,
            totalCost: nextTotalCost,
            liters: nextLiters,
            pricePerLiter: nextPrice,
            isFullTank: nextIsFullTank,
            fuelGrade: existing.fuelGrade,
            note: nextNote,
            imageId: existing.imageId,
          });

          onMarkApplied();
          onNotify?.(`Đã sửa bản ghi đổ xăng: ${proposal.summary}`);
          return;
        }

        if (proposal.logCategory === 'maintenance') {
          const existing = maintenanceLogs.find(
            (l) => l.id === proposal.targetId && l.vehicleId === vehicle.id
          );
          if (!existing) {
            setApplyError('Không tìm thấy bản ghi bảo dưỡng để cập nhật.');
            return;
          }

          const nextDate = toIsoDate(p.date) ?? existing.date;
          const parsedOdo = toNumber(p.odo);
          const nextOdo =
            parsedOdo !== null && parsedOdo > 0
              ? Math.round(parsedOdo)
              : existing.odo;

          const rawTitle = p.title ?? p.categoryName;
          const nextTitle =
            typeof rawTitle === 'string' && rawTitle.trim()
              ? rawTitle.trim()
              : existing.title;

          const parsedCost = toNumber(p.cost ?? p.totalCost);
          const nextCost =
            parsedCost !== null && parsedCost >= 0
              ? Math.round(parsedCost)
              : existing.cost;

          const rawPlace = p.location ?? p.place;
          const nextLocation =
            'location' in p || 'place' in p
              ? typeof rawPlace === 'string' && rawPlace.trim()
                ? rawPlace.trim()
                : undefined
              : existing.location;

          const nextNote =
            'note' in p
              ? typeof p.note === 'string' && p.note.trim()
                ? p.note.trim()
                : undefined
              : existing.note;

          updateMaintenanceLog(existing.id, {
            date: nextDate,
            odo: nextOdo,
            scheduleId: existing.scheduleId,
            title: nextTitle,
            cost: nextCost,
            location: nextLocation,
            note: nextNote,
            imageId: existing.imageId,
          });

          onMarkApplied();
          onNotify?.(`Đã sửa bản ghi bảo dưỡng: ${proposal.summary}`);
          return;
        }
      }

      if (proposal.actionType === 'delete_log' && proposal.targetId) {
        if (proposal.logCategory === 'fuel') {
          deleteFuelLog(proposal.targetId);
          onMarkApplied();
          onNotify?.('Đã xóa bản ghi đổ xăng & cập nhật lại KPI/ODO');
          return;
        }
        if (proposal.logCategory === 'maintenance') {
          deleteMaintenanceLog(proposal.targetId);
          onMarkApplied();
          onNotify?.('Đã xóa bản ghi bảo dưỡng & cập nhật lại thống kê');
          return;
        }
      }

      setApplyError('Không thể xác định loại thao tác hệ thống để áp dụng.');
    } catch (err) {
      setApplyError(
        err instanceof Error
          ? err.message
          : 'Có lỗi khi cập nhật dữ liệu hệ thống.'
      );
    }
  };

  const meta = (() => {
    switch (proposal.actionType) {
      case 'update_vehicle':
        return {
          title: 'Đề xuất cập nhật thông số xe',
          Icon: Bike,
          border: 'border-teal-500/35 dark:border-teal-400/30',
          headerBg: 'bg-teal-500/8 dark:bg-teal-500/10',
          iconClass: 'bg-teal-500/20 text-teal-600 dark:text-teal-300',
          ctaClass:
            'bg-gradient-to-r from-teal-500 to-sky-500 text-slate-950',
          ctaLabel: 'Áp dụng chỉnh sửa',
        };
      case 'update_schedule':
        return {
          title: 'Đề xuất chỉnh lịch bảo dưỡng',
          Icon: Wrench,
          border: 'border-sky-500/35 dark:border-sky-400/30',
          headerBg: 'bg-sky-500/8 dark:bg-sky-500/10',
          iconClass: 'bg-sky-500/20 text-sky-600 dark:text-sky-300',
          ctaClass: 'bg-gradient-to-r from-sky-500 to-blue-500 text-white',
          ctaLabel: 'Áp dụng chỉnh sửa',
        };
      case 'update_log':
        return {
          title: 'Đề xuất sửa bản ghi lịch sử',
          Icon: Edit3,
          border: 'border-indigo-500/35 dark:border-indigo-400/30',
          headerBg: 'bg-indigo-500/8 dark:bg-indigo-500/10',
          iconClass: 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300',
          ctaClass:
            'bg-gradient-to-r from-teal-500 to-sky-500 text-slate-950',
          ctaLabel: 'Áp dụng chỉnh sửa',
        };
      case 'delete_log':
        return {
          title: 'Đề xuất xóa bản ghi lịch sử',
          Icon: Trash2,
          border: 'border-rose-500/40 dark:border-rose-400/35',
          headerBg: 'bg-rose-500/10 dark:bg-rose-500/12',
          iconClass: 'bg-rose-500/20 text-rose-600 dark:text-rose-300',
          ctaClass: 'bg-rose-500 text-white hover:bg-rose-600',
          ctaLabel: 'Xác nhận xóa bản ghi',
        };
    }
  })();

  const HeaderIcon = meta.Icon;

  return (
    <div
      aria-label={meta.title}
      className={`mt-2.5 overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-[#141821] ${meta.border}`}
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-2.5 dark:border-[#232936] ${meta.headerBg}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.iconClass}`}
          >
            <HeaderIcon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-950 dark:text-white">
              {meta.title}
            </p>
            <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
              {proposal.summary}
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
          <Sparkles className="h-2.5 w-2.5" />
          MotoAI
        </span>
      </div>

      {/* Body: Diff List + Warning + Actions */}
      <div className="space-y-3 p-3.5">
        {targetLookup.targetLabel && proposal.actionType !== 'update_vehicle' && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Đối tượng:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {targetLookup.targetLabel}
            </strong>
          </p>
        )}

        {/* Before -> After Diff Preview */}
        <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-[#0B0D12]">
          {displayChanges.map((chg, idx) => (
            <div
              key={`${chg.field}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {chg.label}
              </span>
              <span className="inline-flex flex-wrap items-center gap-1.5 font-numeric text-[11.5px]">
                <span className="text-slate-400 line-through">
                  {chg.oldValue}
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                <span
                  className={`font-bold ${
                    isDelete
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-teal-600 dark:text-teal-300'
                  }`}
                >
                  {chg.newValue}
                </span>
              </span>
            </div>
          ))}
        </div>

        {/* Missing target warning (only if not already applied) */}
        {!isApplied && !targetLookup.exists && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>
              Không tìm thấy mục tương ứng trên xe hiện tại (có thể đã bị xóa hoặc bạn vừa chuyển sang xe khác).
            </span>
          </div>
        )}

        {applyError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
            {applyError}
          </div>
        )}

        {/* Action Buttons */}
        {isApplied ? (
          <button
            type="button"
            disabled
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-default"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Đã áp dụng vào hệ thống ✓</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApply}
              disabled={!targetLookup.exists}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-md transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer ${meta.ctaClass}`}
            >
              {isDelete ? (
                <Trash2 className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-4 w-4 stroke-[2.6]" />
              )}
              <span>{meta.ctaLabel}</span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Hủy bỏ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

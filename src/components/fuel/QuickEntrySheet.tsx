import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  Check,
  Fuel,
  Loader2,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import type {
  FuelGradeKey,
  FuelLog,
  FuelRegion,
  MaintenanceLog,
  QuickFuelPrefill,
  Vehicle,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  formatBytesCompact,
  getReceiptImage,
  saveReceiptImage,
} from '../../lib/imageDb';
import { computeMaintenanceCountdowns } from '../../utils/calculations';
import {
  FUEL_GRADE_OPTIONS,
  getFuelGradeLabel,
  getFuelRegionLabel,
  resolveActiveFuelPrice,
} from '../../utils/fuelPricing';
import { formatKm, formatLiters, formatVnd } from '../../utils/format';

interface QuickEntrySheetProps {
  open: boolean;
  onClose: () => void;
  activeVehicle?: Vehicle;
  initialTab?: 'fuel' | 'maintenance';
  prefill?: QuickFuelPrefill | null;
  prefillScheduleId?: string | null;
  editingFuelLog?: FuelLog | null;
  editingMaintenanceLog?: MaintenanceLog | null;
  onSaved?: (summary: string) => void;
}

const QUICK_FUEL_AMOUNTS = [50000, 70000, 100000];
const QUICK_MAINT_AMOUNTS = [100000, 150000, 250000, 500000];
const OTHER_REPAIR_VALUE = '__other__';

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDecimal(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return 0;
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function matchGradeKeyFromLabel(label?: string): FuelGradeKey {
  if (!label) return 'RON_95_III';
  const upper = label.toUpperCase();
  if (upper.includes('95-V')) return 'RON_95_V';
  if (upper.includes('92')) return 'E5_RON_92_II';
  return 'RON_95_III';
}

export function QuickEntrySheet({
  open,
  onClose,
  activeVehicle,
  initialTab = 'fuel',
  prefill,
  prefillScheduleId,
  editingFuelLog,
  editingMaintenanceLog,
  onSaved,
}: QuickEntrySheetProps) {
  const fuelPrices = useMotoStore((s) => s.fuelPrices);
  const overrides = useMotoStore((s) => s.fuelPriceManualOverrides);
  const addFuelLog = useMotoStore((s) => s.addFuelLog);
  const updateFuelLog = useMotoStore((s) => s.updateFuelLog);
  const addMaintenanceLog = useMotoStore((s) => s.addMaintenanceLog);
  const updateMaintenanceLog = useMotoStore((s) => s.updateMaintenanceLog);

  const isEditingFuel = Boolean(editingFuelLog);
  const isEditingMaintenance = Boolean(editingMaintenanceLog);
  const isEditMode = isEditingFuel || isEditingMaintenance;

  const [sheetTab, setSheetTab] = useState<'fuel' | 'maintenance'>('fuel');

  // Fuel form states
  const [grade, setGrade] = useState<FuelGradeKey>('RON_95_III');
  const [priceStr, setPriceStr] = useState('');
  const [totalCostStr, setTotalCostStr] = useState('');
  const [litersStr, setLitersStr] = useState('');
  const [lastEdited, setLastEdited] = useState<'cost' | 'liters'>('cost');
  const [fuelOdoStr, setFuelOdoStr] = useState('');
  const [fuelDateStr, setFuelDateStr] = useState(todayLocalIso());
  const [isFullTank, setIsFullTank] = useState(true);
  const [fuelNote, setFuelNote] = useState('');
  const [confirmFuelBackfill, setConfirmFuelBackfill] = useState(false);

  // Maintenance form states
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(OTHER_REPAIR_VALUE);
  const [maintTitle, setMaintTitle] = useState('');
  const [maintCostStr, setMaintCostStr] = useState('');
  const [maintOdoStr, setMaintOdoStr] = useState('');
  const [maintDateStr, setMaintDateStr] = useState(todayLocalIso());
  const [maintLocation, setMaintLocation] = useState('');
  const [maintNote, setMaintNote] = useState('');
  const [confirmMaintBackfill, setConfirmMaintBackfill] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);

  // Receipt / ODO photo attachment states (stored in IndexedDB, never localStorage)
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [existingImageId, setExistingImageId] = useState<string | null>(null);
  const [removedExistingImage, setRemovedExistingImage] = useState(false);
  const [imageMetaText, setImageMetaText] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cleanly revoke Object URLs whenever previewUrl changes or component unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const region: FuelRegion = activeVehicle?.defaultFuelRegion ?? 'zone1';

  const scheduleCountdowns = useMemo(() => {
    if (!activeVehicle) return [];
    return computeMaintenanceCountdowns(
      activeVehicle.schedules,
      activeVehicle.currentOdo
    );
  }, [activeVehicle]);

  useEffect(() => {
    if (!open) {
      setPendingImageFile(null);
      setPreviewUrl(null);
      setExistingImageId(null);
      setRemovedExistingImage(false);
      setImageMetaText(null);
      setIsSubmitting(false);
      return;
    }
    if (!activeVehicle) return;
    let cancelled = false;
    setFormError(null);
    setConfirmFuelBackfill(false);
    setConfirmMaintBackfill(false);
    setPendingImageFile(null);
    setRemovedExistingImage(false);
    setIsSubmitting(false);

    const loadExistingPhoto = (imgId?: string) => {
      if (!imgId) {
        setExistingImageId(null);
        setPreviewUrl(null);
        setImageMetaText(null);
        return;
      }
      setExistingImageId(imgId);
      setPreviewUrl(null);
      setImageMetaText('Đang tải ảnh hóa đơn đã lưu...');
      void getReceiptImage(imgId)
        .then((record) => {
          if (cancelled) return;
          if (record?.blob) {
            setPreviewUrl(URL.createObjectURL(record.blob));
            setImageMetaText(
              `Ảnh đã lưu trên máy (${formatBytesCompact(record.blob.size)})`
            );
          } else {
            setPreviewUrl(null);
            setImageMetaText('Không tìm thấy file ảnh trên thiết bị này');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreviewUrl(null);
            setImageMetaText(null);
          }
        });
    };

    if (editingFuelLog) {
      setSheetTab('fuel');
      setGrade(matchGradeKeyFromLabel(editingFuelLog.fuelGrade));
      setPriceStr(String(editingFuelLog.pricePerLiter));
      setTotalCostStr(String(editingFuelLog.totalCost));
      setLitersStr(editingFuelLog.liters.toFixed(2));
      setLastEdited('cost');
      setFuelOdoStr(String(editingFuelLog.odo));
      setFuelDateStr(editingFuelLog.date);
      setIsFullTank(editingFuelLog.isFullTank);
      setFuelNote(editingFuelLog.note ?? '');
      loadExistingPhoto(editingFuelLog.imageId);
      return () => {
        cancelled = true;
      };
    }

    if (editingMaintenanceLog) {
      setSheetTab('maintenance');
      setSelectedScheduleId(editingMaintenanceLog.scheduleId || OTHER_REPAIR_VALUE);
      setMaintTitle(editingMaintenanceLog.title);
      setMaintCostStr(String(editingMaintenanceLog.cost));
      setMaintOdoStr(String(editingMaintenanceLog.odo));
      setMaintDateStr(editingMaintenanceLog.date);
      setMaintLocation(editingMaintenanceLog.location ?? '');
      setMaintNote(editingMaintenanceLog.note ?? '');
      loadExistingPhoto(editingMaintenanceLog.imageId);
      return () => {
        cancelled = true;
      };
    }

    // Add mode initialization (read live fuel price snapshot without re-triggering mid-typing)
    loadExistingPhoto(undefined);
    setSheetTab(prefillScheduleId ? 'maintenance' : initialTab);

    const storeSnap = useMotoStore.getState();
    const defaultGrade: FuelGradeKey = activeVehicle.defaultFuelGrade ?? 'RON_95_III';
    const vehRegion: FuelRegion = activeVehicle.defaultFuelRegion ?? 'zone1';
    setGrade(defaultGrade);
    const resolved = resolveActiveFuelPrice({
      table: storeSnap.fuelPrices,
      overrides: storeSnap.fuelPriceManualOverrides,
      grade: defaultGrade,
      region: vehRegion,
    });
    const autoPrice = resolved.price;
    setPriceStr(String(autoPrice));
    setFuelDateStr(todayLocalIso());
    setFuelOdoStr(String(activeVehicle.currentOdo));
    setIsFullTank(prefill?.isFullTank ?? true);
    setFuelNote(prefill?.note ?? '');

    if (prefill?.totalCost && prefill.totalCost > 0) {
      setTotalCostStr(String(Math.round(prefill.totalCost)));
      const computedLiters =
        prefill.liters && prefill.liters > 0
          ? prefill.liters
          : Number((prefill.totalCost / autoPrice).toFixed(2));
      setLitersStr(computedLiters.toFixed(2));
      setLastEdited('cost');
    } else if (prefill?.liters && prefill.liters > 0) {
      setLitersStr(prefill.liters.toFixed(2));
      setTotalCostStr(String(Math.round(prefill.liters * autoPrice)));
      setLastEdited('cost');
    } else {
      setTotalCostStr('');
      setLitersStr('');
      setLastEdited('cost');
    }

    // Maintenance defaults
    const latestCountdowns = computeMaintenanceCountdowns(
      activeVehicle.schedules,
      activeVehicle.currentOdo
    );
    const defaultSch =
      (prefillScheduleId
        ? activeVehicle.schedules.find((s) => s.id === prefillScheduleId)
        : latestCountdowns[0]?.schedule) ?? null;

    if (defaultSch) {
      setSelectedScheduleId(defaultSch.id);
      setMaintTitle(defaultSch.name);
    } else {
      setSelectedScheduleId(OTHER_REPAIR_VALUE);
      setMaintTitle('');
    }
    setMaintCostStr('');
    setMaintOdoStr(String(activeVehicle.currentOdo));
    setMaintDateStr(todayLocalIso());
    setMaintLocation('');
    setMaintNote('');

    return () => {
      cancelled = true;
    };
  }, [
    open,
    activeVehicle,
    initialTab,
    prefill,
    prefillScheduleId,
    editingFuelLog,
    editingMaintenanceLog,
  ]);

  // Derived Fuel values
  const priceNum = Number(priceStr.replace(/[^0-9]/g, '')) || 0;
  const totalCostNum = Number(totalCostStr.replace(/[^0-9]/g, '')) || 0;
  const litersNum = parseDecimal(litersStr);
  const fuelOdoNum = Number(fuelOdoStr.replace(/[^0-9]/g, '')) || 0;
  const tankLiters = activeVehicle?.fuelTankLiters ?? null;
  const exceedsTank = tankLiters !== null && litersNum > tankLiters + 0.01;
  const isLowerFuelOdo =
    !isEditingFuel &&
    activeVehicle !== undefined &&
    fuelOdoStr.trim() !== '' &&
    fuelOdoNum < activeVehicle.currentOdo;

  // Derived Maintenance values
  const maintCostNum = Number(maintCostStr.replace(/[^0-9]/g, '')) || 0;
  const maintOdoNum = Number(maintOdoStr.replace(/[^0-9]/g, '')) || 0;
  const isLowerMaintOdo =
    !isEditingMaintenance &&
    activeVehicle !== undefined &&
    maintOdoStr.trim() !== '' &&
    maintOdoNum < activeVehicle.currentOdo;
  const selectedScheduleObj =
    selectedScheduleId !== OTHER_REPAIR_VALUE
      ? activeVehicle?.schedules.find((s) => s.id === selectedScheduleId) ?? null
      : null;

  const handleGradeChange = (nextGrade: FuelGradeKey) => {
    setGrade(nextGrade);
    const resolved = resolveActiveFuelPrice({
      table: fuelPrices,
      overrides,
      grade: nextGrade,
      region,
    });
    const nextPrice = resolved.price;
    setPriceStr(String(nextPrice));
    if (lastEdited === 'cost' && totalCostNum > 0 && nextPrice > 0) {
      setLitersStr((totalCostNum / nextPrice).toFixed(2));
    } else if (lastEdited === 'liters' && litersNum > 0 && nextPrice > 0) {
      setTotalCostStr(String(Math.round(litersNum * nextPrice)));
    }
  };

  const handlePriceChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setPriceStr(digits);
    const p = Number(digits) || 0;
    if (p <= 0) return;
    if (lastEdited === 'cost' && totalCostNum > 0) {
      setLitersStr((totalCostNum / p).toFixed(2));
    } else if (lastEdited === 'liters' && litersNum > 0) {
      setTotalCostStr(String(Math.round(litersNum * p)));
    }
  };

  const handleTotalCostChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setTotalCostStr(digits);
    setLastEdited('cost');
    setFormError(null);
    const cost = Number(digits) || 0;
    if (cost > 0 && priceNum > 0) {
      setLitersStr((cost / priceNum).toFixed(2));
    } else if (cost === 0) {
      setLitersStr('');
    }
  };

  const handleLitersChange = (raw: string) => {
    const sanitized = raw.replace(/[^0-9.,]/g, '');
    setLitersStr(sanitized);
    setLastEdited('liters');
    setFormError(null);
    const l = parseDecimal(sanitized);
    if (l > 0 && priceNum > 0) {
      setTotalCostStr(String(Math.round(l * priceNum)));
    } else if (l === 0) {
      setTotalCostStr('');
    }
  };

  const handleScheduleSelectionChange = (nextId: string) => {
    setSelectedScheduleId(nextId);
    setFormError(null);
    if (nextId === OTHER_REPAIR_VALUE) {
      if (
        activeVehicle?.schedules.some((s) => s.name === maintTitle.trim())
      ) {
        setMaintTitle('');
      }
      return;
    }
    const found = activeVehicle?.schedules.find((s) => s.id === nextId);
    if (found) {
      setMaintTitle(found.name);
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP...).');
      return;
    }
    setFormError(null);
    setPendingImageFile(file);
    setRemovedExistingImage(false);
    setPreviewUrl(URL.createObjectURL(file));
    setImageMetaText(
      `${file.name} (${formatBytesCompact(file.size)}) • Tự nén JPEG khi lưu`
    );
  };

  const handleRemovePhoto = () => {
    setPendingImageFile(null);
    setPreviewUrl(null);
    setImageMetaText(null);
    if (existingImageId) {
      setRemovedExistingImage(true);
    }
  };

  const resolveImageIdForSubmit = async (
    vehicleId: string
  ): Promise<string | undefined> => {
    if (pendingImageFile) {
      const saved = await saveReceiptImage(pendingImageFile, vehicleId);
      return saved.id;
    }
    if (existingImageId && !removedExistingImage) {
      return existingImageId;
    }
    return undefined;
  };

  const handleSubmitFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle || isSubmitting) return;

    if (priceNum <= 0) {
      setFormError('Vui lòng nhập đơn giá xăng/lít hợp lệ.');
      return;
    }
    if (totalCostNum <= 0 || litersNum <= 0) {
      setFormError('Vui lòng nhập số tiền đã trả hoặc số lít xăng đã đổ.');
      return;
    }
    if (fuelOdoNum <= 0) {
      setFormError('Vui lòng nhập số km trên đồng hồ ODO.');
      return;
    }
    if (isLowerFuelOdo && !confirmFuelBackfill) {
      setFormError(
        `ODO (${formatKm(fuelOdoNum)}) thấp hơn mốc hiện tại (${formatKm(activeVehicle.currentOdo)}). Hãy tick xác nhận nhập bù lịch sử cũ.`
      );
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const finalImageId = await resolveImageIdForSubmit(activeVehicle.id);

      const payload = {
        date: fuelDateStr || todayLocalIso(),
        odo: Math.round(fuelOdoNum),
        liters: Number(litersNum.toFixed(2)),
        pricePerLiter: Math.round(priceNum),
        totalCost: Math.round(totalCostNum),
        isFullTank,
        fuelGrade: getFuelGradeLabel(grade),
        note: fuelNote.trim() || undefined,
        imageId: finalImageId,
      };

      if (editingFuelLog) {
        updateFuelLog(editingFuelLog.id, payload);
        onSaved?.(`Đã cập nhật bản ghi đổ xăng (${formatVnd(payload.totalCost)})`);
      } else {
        addFuelLog({ ...payload, vehicleId: activeVehicle.id });
        onSaved?.(
          finalImageId
            ? `Đã lưu ${formatLiters(payload.liters, true)} + ảnh hóa đơn`
            : `Đã lưu ${formatLiters(payload.liters, true)} (${formatVnd(payload.totalCost)})`
        );
      }

      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể nén hoặc lưu ảnh hóa đơn. Hãy thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle || isSubmitting) return;

    const cleanTitle = maintTitle.trim();
    if (!cleanTitle) {
      setFormError('Vui lòng nhập tên hạng mục bảo dưỡng hoặc sửa chữa.');
      return;
    }
    if (maintCostStr.trim() === '' || maintCostNum < 0) {
      setFormError('Vui lòng nhập chi phí bảo dưỡng (nhập 0 nếu bảo hành miễn phí).');
      return;
    }
    if (maintOdoNum <= 0) {
      setFormError('Vui lòng nhập số km ODO khi thực hiện.');
      return;
    }
    if (isLowerMaintOdo && !confirmMaintBackfill) {
      setFormError(
        `ODO (${formatKm(maintOdoNum)}) thấp hơn mốc hiện tại (${formatKm(activeVehicle.currentOdo)}). Hãy tick xác nhận nhập bù lịch sử cũ.`
      );
      return;
    }

    const scheduleId =
      selectedScheduleId === OTHER_REPAIR_VALUE ? null : selectedScheduleId;

    setIsSubmitting(true);
    setFormError(null);

    try {
      const finalImageId = await resolveImageIdForSubmit(activeVehicle.id);

      const payload = {
        date: maintDateStr || todayLocalIso(),
        odo: Math.round(maintOdoNum),
        scheduleId,
        title: cleanTitle,
        cost: Math.round(maintCostNum),
        location: maintLocation.trim() || undefined,
        note: maintNote.trim() || undefined,
        imageId: finalImageId,
      };

      if (editingMaintenanceLog) {
        updateMaintenanceLog(editingMaintenanceLog.id, payload);
        onSaved?.(`Đã cập nhật bảo dưỡng: ${cleanTitle}`);
      } else {
        addMaintenanceLog({ ...payload, vehicleId: activeVehicle.id });
        onSaved?.(
          scheduleId
            ? `Đã lưu & đặt lại đếm ngược: ${cleanTitle}`
            : `Đã lưu sửa chữa: ${cleanTitle}`
        );
      }

      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể nén hoặc lưu ảnh hóa đơn. Hãy thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPhotoAttachmentSection = (accent: 'teal' | 'sky') => {
    const accentClasses =
      accent === 'teal'
        ? 'hover:border-teal-500/60 hover:bg-teal-500/5 text-teal-600 dark:text-teal-300'
        : 'hover:border-sky-500/60 hover:bg-sky-500/5 text-sky-600 dark:text-sky-300';

    return (
      <div>
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Ảnh hóa đơn / Mặt đồng hồ ODO (tùy chọn)
        </span>

        {previewUrl ? (
          <div className="mt-1.5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700/80 dark:bg-[#0B0D12]">
            <img
              src={previewUrl}
              alt="Xem trước ảnh hóa đơn đính kèm"
              className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {pendingImageFile ? 'Ảnh sẵn sàng lưu' : 'Ảnh hóa đơn đã đính kèm'}
              </p>
              {imageMetaText && (
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {imageMetaText}
                </p>
              )}
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="mt-1 text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-300 cursor-pointer"
              >
                Chọn ảnh khác
              </button>
            </div>
            <button
              type="button"
              onClick={handleRemovePhoto}
              aria-label="Gỡ ảnh đính kèm"
              title="Gỡ ảnh"
              className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className={`mt-1.5 flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors dark:border-slate-700 dark:bg-[#0B0D12] cursor-pointer ${accentClasses}`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                Đính kèm ảnh hóa đơn / ODO
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Chụp trực tiếp hoặc chọn thư viện • Tự nén nhẹ (~100–250 KB)
              </span>
            </div>
          </button>
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-entry-sheet-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          {/* Bottom Sheet / Modal Surface */}
          <motion.div
            initial={{ opacity: 0, y: 48 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 48 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl dark:border-[#232936] dark:bg-[#141821]"
          >
            {/* Header */}
            <div className="shrink-0 border-b border-slate-200/80 px-5 pb-3.5 pt-4 dark:border-[#232936]">
              <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2
                    id="quick-entry-sheet-title"
                    className="text-base font-bold text-slate-950 dark:text-white"
                  >
                    {isEditingFuel
                      ? 'Chỉnh sửa lần đổ xăng'
                      : isEditingMaintenance
                        ? 'Chỉnh sửa bản ghi bảo dưỡng'
                        : 'Ghi nhận nhanh'}
                  </h2>
                  {activeVehicle && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeVehicle.name} • ODO{' '}
                      <span className="font-numeric font-semibold">
                        {formatKm(activeVehicle.currentOdo)}
                      </span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng hộp thoại"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Mode Tabs (hidden when editing a specific record type) */}
              {!isEditMode && (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1 dark:bg-[#0B0D12]">
                  <button
                    type="button"
                    onClick={() => {
                      setSheetTab('fuel');
                      setFormError(null);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      sheetTab === 'fuel'
                        ? 'bg-teal-500 text-slate-950 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Fuel className="h-4 w-4" />
                    <span>Đổ xăng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSheetTab('maintenance');
                      setFormError(null);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      sheetTab === 'maintenance'
                        ? 'bg-sky-500 text-slate-950 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Wrench className="h-4 w-4" />
                    <span>Bảo dưỡng / Thay đồ</span>
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {/* Shared hidden file input for receipt/ODO camera or gallery upload */}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoFileChange}
                className="hidden"
                aria-label="Đính kèm ảnh hóa đơn hoặc mặt đồng hồ ODO"
              />

              {formError && (
                <div className="mb-3.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              {sheetTab === 'fuel' ? (
                <form
                  id="quick-fuel-form"
                  onSubmit={(e) => void handleSubmitFuel(e)}
                  className="space-y-3.5"
                >
                  {/* Fuel Grade Selector */}
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Loại xăng ({getFuelRegionLabel(region)})
                      </span>
                      {!isEditingFuel && (
                        <span className="text-[11px] text-teal-600 dark:text-teal-300">
                          Tự điền giá Petrolimex
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {FUEL_GRADE_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleGradeChange(opt.key)}
                          className={`min-h-[40px] rounded-xl border px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                            grade === opt.key
                              ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-[#0B0D12] dark:text-slate-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Cost Chips */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="fuel-total-cost"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Số tiền đã trả (VNĐ)
                      </label>
                      <div className="flex items-center gap-1">
                        {QUICK_FUEL_AMOUNTS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => handleTotalCostChange(String(amt))}
                            className="rounded-lg bg-slate-100 px-2 py-1 font-numeric text-[11px] font-semibold text-slate-700 hover:bg-teal-500/15 hover:text-teal-700 dark:bg-[#0B0D12] dark:text-slate-300 dark:hover:text-teal-300 cursor-pointer"
                          >
                            {amt / 1000}k
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="fuel-total-cost"
                      type="text"
                      inputMode="numeric"
                      value={totalCostStr}
                      onChange={(e) => handleTotalCostChange(e.target.value)}
                      placeholder="VD: 100000 (tự tính ra số lít)"
                      className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-numeric text-base font-bold text-slate-950 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </div>

                  {/* Price/L & Liters */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Giá xăng / lít (đ)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={priceStr}
                        onChange={(e) => handlePriceChange(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Số lít (tự tính)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={litersStr}
                        onChange={(e) => handleLitersChange(e.target.value)}
                        placeholder="VD: 3.85"
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-bold text-teal-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-teal-300"
                      />
                    </label>
                  </div>

                  {/* Over-tank warning */}
                  {exceedsTank && tankLiters !== null && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <p>
                        Số lít (<strong className="font-numeric">{formatLiters(litersNum, true)}</strong>) vượt quá dung tích bình{' '}
                        <strong className="font-numeric">{formatLiters(tankLiters)}</strong> của {activeVehicle?.model}. Kiểm tra lại trước khi lưu.
                      </p>
                    </div>
                  )}

                  {/* ODO & Date */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Đồng hồ ODO (km)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={fuelOdoStr}
                        onChange={(e) => {
                          setFuelOdoStr(e.target.value);
                          setFormError(null);
                        }}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Ngày đổ
                      </span>
                      <input
                        type="date"
                        value={fuelDateStr}
                        onChange={(e) => setFuelDateStr(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  </div>

                  {/* Backfill ODO confirmation */}
                  {isLowerFuelOdo && activeVehicle && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                      <input
                        type="checkbox"
                        checked={confirmFuelBackfill}
                        onChange={(e) => setConfirmFuelBackfill(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-amber-500"
                      />
                      <span>
                        ODO nhỏ hơn mốc gần nhất ({formatKm(activeVehicle.currentOdo)}). Xác nhận đây là lần <strong>nhập bù lịch sử cũ</strong>.
                      </span>
                    </label>
                  )}

                  {/* Full tank checkbox */}
                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2 dark:border-slate-800 dark:bg-[#0E121A]">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Đổ đầy bình
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Dùng để tính chính xác mức tiêu hao km/L
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={isFullTank}
                      onChange={(e) => setIsFullTank(e.target.checked)}
                      className="h-5 w-5 accent-teal-500"
                    />
                  </label>

                  {/* Optional Note */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Ghi chú (tùy chọn)
                    </span>
                    <input
                      type="text"
                      value={fuelNote}
                      onChange={(e) => setFuelNote(e.target.value)}
                      placeholder="VD: Cây xăng Petrolimex gần nhà..."
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  {/* Receipt / ODO Photo Attachment */}
                  {renderPhotoAttachmentSection('teal')}
                </form>
              ) : (
                /* MAINTENANCE FORM */
                <form
                  id="quick-maintenance-form"
                  onSubmit={(e) => void handleSubmitMaintenance(e)}
                  className="space-y-3.5"
                >
                  {/* Schedule Selector */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Hạng mục định kỳ / Sửa chữa
                    </span>
                    <select
                      value={selectedScheduleId}
                      onChange={(e) => handleScheduleSelectionChange(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    >
                      <optgroup label="Hạng mục bảo dưỡng định kỳ của xe">
                        {activeVehicle?.schedules.map((sch) => {
                          const cd = scheduleCountdowns.find(
                            (c) => c.schedule.id === sch.id
                          );
                          const statusHint = cd
                            ? cd.urgency === 'overdue'
                              ? ` — Quá hạn ${formatKm(Math.abs(cd.remainingKm))}`
                              : ` — Còn ${formatKm(cd.remainingKm)}`
                            : !sch.enabled
                              ? ' (Đang tắt)'
                              : '';
                          return (
                            <option key={sch.id} value={sch.id}>
                              {sch.name}
                              {statusHint}
                            </option>
                          );
                        })}
                      </optgroup>
                      <optgroup label="Phát sinh ngoài định kỳ">
                        <option value={OTHER_REPAIR_VALUE}>
                          Sửa chữa khác (không theo chu kỳ)
                        </option>
                      </optgroup>
                    </select>
                  </label>

                  {/* Auto-reset info pill */}
                  {selectedScheduleObj && (
                    <div className="flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-900 dark:text-sky-200">
                      <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                      <span>
                        Khi lưu, thanh đếm ngược <strong>{selectedScheduleObj.name}</strong> (chu kỳ{' '}
                        <span className="font-numeric">{formatKm(selectedScheduleObj.intervalKm)}</span>) sẽ tự động đặt lại mốc ODO &amp; ngày mới.
                      </span>
                    </div>
                  )}

                  {/* Title */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tên công việc / Phụ tùng <span className="text-rose-500">*</span>
                    </span>
                    <input
                      type="text"
                      value={maintTitle}
                      onChange={(e) => {
                        setMaintTitle(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="VD: Thay nhớt máy Pro Honda 10W-30, vá lốp..."
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  {/* Cost + Quick Chips */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="maint-cost"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Chi phí (VNĐ)
                      </label>
                      <div className="flex items-center gap-1">
                        {QUICK_MAINT_AMOUNTS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              setMaintCostStr(String(amt));
                              setFormError(null);
                            }}
                            className="rounded-lg bg-slate-100 px-2 py-1 font-numeric text-[11px] font-semibold text-slate-700 hover:bg-sky-500/15 hover:text-sky-700 dark:bg-[#0B0D12] dark:text-slate-300 dark:hover:text-sky-300 cursor-pointer"
                          >
                            {amt / 1000}k
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      id="maint-cost"
                      type="text"
                      inputMode="numeric"
                      value={maintCostStr}
                      onChange={(e) => {
                        setMaintCostStr(e.target.value.replace(/[^0-9]/g, ''));
                        setFormError(null);
                      }}
                      placeholder="VD: 155000 (nhập 0 nếu miễn phí)"
                      className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 font-numeric text-base font-bold text-slate-950 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </div>

                  {/* ODO & Date */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Đồng hồ ODO (km)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={maintOdoStr}
                        onChange={(e) => {
                          setMaintOdoStr(e.target.value);
                          setFormError(null);
                        }}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-numeric text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Ngày thực hiện
                      </span>
                      <input
                        type="date"
                        value={maintDateStr}
                        onChange={(e) => setMaintDateStr(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                      />
                    </label>
                  </div>

                  {/* Lower ODO backfill confirmation */}
                  {isLowerMaintOdo && activeVehicle && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                      <input
                        type="checkbox"
                        checked={confirmMaintBackfill}
                        onChange={(e) => setConfirmMaintBackfill(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-amber-500"
                      />
                      <span>
                        ODO nhỏ hơn mốc gần nhất ({formatKm(activeVehicle.currentOdo)}). Xác nhận đây là lần <strong>nhập bù lịch sử cũ</strong>.
                      </span>
                    </label>
                  )}

                  {/* Location */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Địa điểm / Tiệm sửa (tùy chọn)
                    </span>
                    <input
                      type="text"
                      value={maintLocation}
                      onChange={(e) => setMaintLocation(e.target.value)}
                      placeholder="VD: HEAD Honda, Yamaha Town, Gara gần nhà..."
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  {/* Note */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Ghi chú (tùy chọn)
                    </span>
                    <input
                      type="text"
                      value={maintNote}
                      onChange={(e) => setMaintNote(e.target.value)}
                      placeholder="VD: Nhớt 800ml JASO MB, thợ báo lốp còn tốt..."
                      className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                    />
                  </label>

                  {/* Receipt / ODO Photo Attachment */}
                  {renderPhotoAttachmentSection('sky')}
                </form>
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-[#232936] dark:bg-[#10141C]">
              {sheetTab === 'fuel' ? (
                <button
                  type="submit"
                  form="quick-fuel-form"
                  disabled={isSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-sky-500 text-sm font-bold text-slate-950 shadow-md transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang nén &amp; lưu ảnh...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 stroke-[2.6]" />
                      <span>
                        {isEditingFuel ? 'Cập nhật lần đổ xăng' : 'Lưu lần đổ xăng'}
                        {totalCostNum > 0 ? ` • ${formatVnd(totalCostNum)}` : ''}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="submit"
                  form="quick-maintenance-form"
                  disabled={isSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 text-sm font-bold text-white shadow-md transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang nén &amp; lưu ảnh...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 stroke-[2.6]" />
                      <span>
                        {isEditingMaintenance ? 'Cập nhật bảo dưỡng' : 'Lưu bảo dưỡng'}
                        {maintCostStr.trim() !== '' ? ` • ${formatVnd(maintCostNum)}` : ''}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Fuel,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ExtractedLogDraft,
  MaintenanceSchedule,
  Vehicle,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import { saveReceiptImage } from '../../lib/imageDb';
import {
  getFuelGradeLabel,
  resolveActiveFuelPrice,
} from '../../utils/fuelPricing';
import { formatKm, formatLiters, formatVnd } from '../../utils/format';

interface LogExtractActionCardProps {
  extract: ExtractedLogDraft;
  vehicle: Vehicle;
  actionStatus: 'saved' | 'dismissed' | null;
  hasAttachedPhoto: boolean;
  resolveImageBlob: () => Promise<Blob | null>;
  onMarkSaved: () => void;
  onDismiss: () => void;
  onNotify?: (msg: string) => void;
}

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

function normalizeViText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fuzzy-match an AI-extracted Vietnamese maintenance category (e.g. "Nhớt máy", "Nhớt láp",
 * "Lọc gió", "Nhông sên dĩa") to one of the active vehicle's periodic schedules.
 */
function findMatchingSchedule(
  categoryName: string | null,
  schedules: MaintenanceSchedule[]
): MaintenanceSchedule | null {
  if (!categoryName || schedules.length === 0) return null;
  const q = normalizeViText(categoryName);
  if (!q) return null;

  // Direct substring match first
  for (const sch of schedules) {
    const target = normalizeViText(sch.name);
    if (target.includes(q) || q.includes(target)) {
      return sch;
    }
  }

  // Keyword heuristics for common Vietnamese motorcycle service terms
  const keywordPairs: [RegExp, RegExp][] = [
    [/nhot lap|dau hop so|truyen dong cuoi|dau lap/, /nhot lap|truyen dong cuoi/],
    [/nhot may|dau may|thay nhot|thay dau/, /nhot may|dau dong co/],
    [/loc gio|air filter/, /loc gio/],
    [/loc nhot|loc dau/, /loc nhot/],
    [/day curoa|curoa|bi noi|noi xe|bo noi/, /curoa|noi/],
    [/nhong sen|sen dia|xich|tang sen|tang xich/, /nhong sen|xich/],
    [/nuoc lam mat|nuoc mat|coolant/, /nuoc lam mat/],
    [/bugi|bu gi|spark/, /bugi/],
    [/ma phanh|bo thang|phanh|thang/, /phanh|thang/],
    [/lop|vo xe|banh xe/, /lop|vo/],
  ];

  for (const [queryPattern, schedulePattern] of keywordPairs) {
    if (queryPattern.test(q)) {
      const matched = schedules.find((s) =>
        schedulePattern.test(normalizeViText(s.name))
      );
      if (matched) return matched;
    }
  }

  return null;
}

export function LogExtractActionCard({
  extract,
  vehicle,
  actionStatus,
  hasAttachedPhoto,
  resolveImageBlob,
  onMarkSaved,
  onDismiss,
  onNotify,
}: LogExtractActionCardProps) {
  const fuelPrices = useMotoStore((s) => s.fuelPrices);
  const overrides = useMotoStore((s) => s.fuelPriceManualOverrides);
  const addFuelLog = useMotoStore((s) => s.addFuelLog);
  const addMaintenanceLog = useMotoStore((s) => s.addMaintenanceLog);

  const isFuel = extract.recordType === 'fuel';
  const isSaved = actionStatus === 'saved';

  const defaultGrade = vehicle.defaultFuelGrade ?? 'RON_95_III';
  const defaultRegion = vehicle.defaultFuelRegion ?? 'zone1';

  const appFuelPrice = useMemo(() => {
    return resolveActiveFuelPrice({
      table: fuelPrices,
      overrides,
      grade: defaultGrade,
      region: defaultRegion,
    }).price;
  }, [fuelPrices, overrides, defaultGrade, defaultRegion]);

  // Initial form state for Fuel mode
  const fuelInit = useMemo(() => {
    if (extract.recordType !== 'fuel') {
      return {
        date: todayLocalIso(),
        dateDefaulted: true,
        odo: '',
        totalCost: '',
        liters: '',
        pricePerLiter: String(appFuelPrice),
        isFullTank: true,
        note: 'Ghi nhận qua MotoAI',
        litersAutoCalcPrice: null as number | null,
        costAutoCalcPrice: null as number | null,
      };
    }

    let price = extract.pricePerLiter ?? 0;
    let cost = extract.totalCost ?? 0;
    let liters = extract.liters ?? 0;

    if (price <= 0 && cost > 0 && liters > 0) {
      price = Math.round(cost / liters);
    }
    if (price <= 0) {
      price = appFuelPrice;
    }

    let litersAutoCalcPrice: number | null = null;
    let costAutoCalcPrice: number | null = null;

    if (cost > 0 && liters <= 0 && price > 0) {
      liters = Number((cost / price).toFixed(2));
      litersAutoCalcPrice = price;
    } else if (liters > 0 && cost <= 0 && price > 0) {
      cost = Math.round(liters * price);
      costAutoCalcPrice = price;
    }

    return {
      date: extract.date ?? todayLocalIso(),
      dateDefaulted: extract.date === null,
      odo: extract.odo !== null ? String(extract.odo) : '',
      totalCost: cost > 0 ? String(cost) : '',
      liters: liters > 0 ? liters.toFixed(2) : '',
      pricePerLiter: price > 0 ? String(price) : '',
      isFullTank: extract.isFullTank,
      note: extract.note ?? 'Ghi nhận qua MotoAI',
      litersAutoCalcPrice,
      costAutoCalcPrice,
    };
  }, [extract, appFuelPrice]);

  // Initial form state for Maintenance mode
  const maintInit = useMemo(() => {
    if (extract.recordType !== 'maintenance') {
      return {
        date: todayLocalIso(),
        dateDefaulted: true,
        odo: '',
        scheduleId: OTHER_REPAIR_VALUE,
        title: '',
        cost: '',
        place: '',
        note: 'Ghi nhận qua MotoAI',
      };
    }
    const matched = findMatchingSchedule(extract.categoryName, vehicle.schedules);
    return {
      date: extract.date ?? todayLocalIso(),
      dateDefaulted: extract.date === null,
      odo: extract.odo !== null ? String(extract.odo) : '',
      scheduleId: matched ? matched.id : OTHER_REPAIR_VALUE,
      title: extract.categoryName || matched?.name || '',
      cost: extract.cost !== null ? String(extract.cost) : '',
      place: extract.place ?? '',
      note: extract.note ?? 'Ghi nhận qua MotoAI',
    };
  }, [extract, vehicle.schedules]);

  // Shared states
  const [dateStr, setDateStr] = useState(
    isFuel ? fuelInit.date : maintInit.date
  );
  const [odoStr, setOdoStr] = useState(isFuel ? fuelInit.odo : maintInit.odo);
  const [note, setNote] = useState(isFuel ? fuelInit.note : maintInit.note);
  const [confirmBackfill, setConfirmBackfill] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Fuel-specific states
  const [totalCostStr, setTotalCostStr] = useState(fuelInit.totalCost);
  const [litersStr, setLitersStr] = useState(fuelInit.liters);
  const [priceStr, setPriceStr] = useState(fuelInit.pricePerLiter);
  const [lastEdited, setLastEdited] = useState<'cost' | 'liters'>(
    fuelInit.costAutoCalcPrice ? 'liters' : 'cost'
  );
  const [isFullTank, setIsFullTank] = useState(fuelInit.isFullTank);

  // Maintenance-specific states
  const [selectedScheduleId, setSelectedScheduleId] = useState(
    maintInit.scheduleId
  );
  const [maintTitle, setMaintTitle] = useState(maintInit.title);
  const [maintCostStr, setMaintCostStr] = useState(maintInit.cost);
  const [maintPlace, setMaintPlace] = useState(maintInit.place);

  // Hide cleanly if user clicked "Không lưu"
  if (actionStatus === 'dismissed') {
    return null;
  }

  // Derived numeric values
  const typedOdoNum = Number(odoStr.replace(/[^0-9]/g, '')) || 0;
  const hasTypedOdo = odoStr.trim().length > 0;
  const effectiveOdo = hasTypedOdo ? typedOdoNum : vehicle.currentOdo;
  const isLowerOdo =
    hasTypedOdo && typedOdoNum > 0 && typedOdoNum < vehicle.currentOdo;

  const priceNum = Number(priceStr.replace(/[^0-9]/g, '')) || 0;
  const totalCostNum = Number(totalCostStr.replace(/[^0-9]/g, '')) || 0;
  const litersNum = parseDecimal(litersStr);
  const tankLiters = vehicle.fuelTankLiters;
  const exceedsTank =
    isFuel && tankLiters !== null && litersNum > tankLiters + 0.01;

  const maintCostNum = Number(maintCostStr.replace(/[^0-9]/g, '')) || 0;
  const matchedScheduleObj =
    !isFuel && selectedScheduleId !== OTHER_REPAIR_VALUE
      ? vehicle.schedules.find((s) => s.id === selectedScheduleId) ?? null
      : null;

  const handleTotalCostChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setTotalCostStr(digits);
    setLastEdited('cost');
    setErrorMsg(null);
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
    setErrorMsg(null);
    const l = parseDecimal(sanitized);
    if (l > 0 && priceNum > 0) {
      setTotalCostStr(String(Math.round(l * priceNum)));
    } else if (l === 0) {
      setTotalCostStr('');
    }
  };

  const handlePriceChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setPriceStr(digits);
    setErrorMsg(null);
    const p = Number(digits) || 0;
    if (p <= 0) return;
    if (lastEdited === 'cost' && totalCostNum > 0) {
      setLitersStr((totalCostNum / p).toFixed(2));
    } else if (lastEdited === 'liters' && litersNum > 0) {
      setTotalCostStr(String(Math.round(litersNum * p)));
    }
  };

  const handleScheduleChange = (nextId: string) => {
    setSelectedScheduleId(nextId);
    setErrorMsg(null);
    if (nextId !== OTHER_REPAIR_VALUE) {
      const sch = vehicle.schedules.find((s) => s.id === nextId);
      if (sch && !maintTitle.trim()) {
        setMaintTitle(sch.name);
      }
    }
  };

  const handleSave = async () => {
    if (isSaved || saving) return;

    if (effectiveOdo <= 0) {
      setErrorMsg('Vui lòng nhập số km ODO hiện tại của xe trước khi lưu.');
      return;
    }

    if (isLowerOdo && !confirmBackfill) {
      setErrorMsg(
        `ODO (${formatKm(typedOdoNum)}) nhỏ hơn mốc hiện tại (${formatKm(vehicle.currentOdo)}). Hãy tick xác nhận nhập bù lịch sử cũ.`
      );
      return;
    }

    if (isFuel) {
      if (totalCostNum <= 0 || litersNum <= 0) {
        setErrorMsg('Vui lòng nhập Tổng tiền hoặc Số lít hợp lệ.');
        return;
      }
    } else {
      if (!maintTitle.trim()) {
        setErrorMsg('Vui lòng nhập tên hạng mục bảo dưỡng hoặc sửa chữa.');
        return;
      }
      if (maintCostStr.trim() === '' || maintCostNum < 0) {
        setErrorMsg('Vui lòng nhập chi phí (nhập 0 nếu bảo hành miễn phí).');
        return;
      }
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      let attachedImageId: string | undefined;
      if (hasAttachedPhoto) {
        try {
          const blob = await resolveImageBlob();
          if (blob) {
            const savedImg = await saveReceiptImage(blob, vehicle.id);
            attachedImageId = savedImg.id;
          }
        } catch (imgErr) {
          console.warn(
            '[MotoAI] Lưu ảnh vào IndexedDB thất bại, vẫn tiếp tục lưu bản ghi:',
            imgErr
          );
        }
      }

      if (isFuel) {
        const effectivePrice =
          priceNum > 0 ? priceNum : Math.round(totalCostNum / litersNum);

        addFuelLog({
          vehicleId: vehicle.id,
          date: dateStr || todayLocalIso(),
          odo: Math.round(effectiveOdo),
          liters: Number(litersNum.toFixed(2)),
          pricePerLiter: Math.round(effectivePrice),
          totalCost: Math.round(totalCostNum),
          isFullTank,
          fuelGrade: getFuelGradeLabel(defaultGrade),
          note: note.trim() || 'Ghi nhận qua MotoAI',
          imageId: attachedImageId,
        });

        onMarkSaved();
        onNotify?.(
          attachedImageId
            ? `Đã lưu ${formatLiters(litersNum, true)} (${formatVnd(totalCostNum)}) + ảnh hóa đơn vào lịch sử`
            : `Đã lưu ${formatLiters(litersNum, true)} (${formatVnd(totalCostNum)}) vào lịch sử đổ xăng`
        );
      } else {
        const scheduleId =
          selectedScheduleId === OTHER_REPAIR_VALUE ? null : selectedScheduleId;
        const cleanTitle = maintTitle.trim();

        addMaintenanceLog({
          vehicleId: vehicle.id,
          date: dateStr || todayLocalIso(),
          odo: Math.round(effectiveOdo),
          scheduleId,
          title: cleanTitle,
          cost: Math.round(maintCostNum),
          location: maintPlace.trim() || undefined,
          note: note.trim() || 'Ghi nhận qua MotoAI',
          imageId: attachedImageId,
        });

        onMarkSaved();
        onNotify?.(
          scheduleId
            ? `Đã lưu & đặt lại đếm ngược: ${cleanTitle} (${formatVnd(maintCostNum)})`
            : `Đã lưu bảo dưỡng: ${cleanTitle} (${formatVnd(maintCostNum)})`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const accentBorder = isFuel
    ? 'border-teal-500/35 dark:border-teal-400/30'
    : 'border-sky-500/35 dark:border-sky-400/30';
  const headerBg = isFuel
    ? 'bg-teal-500/8 dark:bg-teal-500/10'
    : 'bg-sky-500/8 dark:bg-sky-500/10';
  const iconBox = isFuel
    ? 'bg-teal-500/20 text-teal-600 dark:text-teal-300'
    : 'bg-sky-500/20 text-sky-600 dark:text-sky-300';

  return (
    <div
      aria-label={
        isFuel
          ? 'Thẻ xác nhận lưu đổ xăng'
          : 'Thẻ xác nhận lưu bảo dưỡng'
      }
      className={`mt-2.5 overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-[#141821] ${accentBorder}`}
    >
      {/* Card Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-2.5 dark:border-[#232936] ${headerBg}`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBox}`}
          >
            {isFuel ? (
              <Fuel className="h-3.5 w-3.5" />
            ) : (
              <Wrench className="h-3.5 w-3.5" />
            )}
          </span>
          <div>
            <p className="text-xs font-bold text-slate-950 dark:text-white">
              {isFuel
                ? 'Xác nhận lưu lịch sử Đổ xăng'
                : 'Xác nhận lưu lịch sử Bảo dưỡng'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {vehicle.name} • Có thể chỉnh nhanh trước khi lưu
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hasAttachedPhoto && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
              <ImageIcon className="h-2.5 w-2.5" />
              Kèm ảnh
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
            <Sparkles className="h-2.5 w-2.5" />
            MotoAI
          </span>
        </div>
      </div>

      {/* Form Body */}
      <div className="space-y-3 p-3.5">
        {/* Row 1: Date & ODO (shared for both Fuel & Maintenance) */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>{isFuel ? 'Ngày đổ' : 'Ngày thực hiện'}</span>
              {(isFuel ? fuelInit.dateDefaulted : maintInit.dateDefaulted) && (
                <span className="text-[10px] font-normal text-slate-400">
                  Hôm nay
                </span>
              )}
            </span>
            <input
              type="date"
              disabled={isSaved}
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>Số ODO (km)</span>
              {!hasTypedOdo && !isSaved ? (
                <span className="rounded bg-amber-500/18 px-1 py-0.5 text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                  Bổ sung nếu có
                </span>
              ) : (
                <span className="font-numeric text-[10px] font-normal text-slate-400">
                  Hiện: {formatKm(vehicle.currentOdo)}
                </span>
              )}
            </span>
            <input
              type="number"
              min={0}
              disabled={isSaved}
              value={odoStr}
              onChange={(e) => {
                setOdoStr(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={
                vehicle.currentOdo > 0
                  ? `Hiện tại: ${vehicle.currentOdo.toLocaleString('vi-VN')} km`
                  : 'Nhập số km ODO'
              }
              className={`mt-1 h-10 w-full rounded-xl border px-2.5 font-numeric text-xs font-bold focus:outline-none disabled:opacity-65 ${
                !hasTypedOdo && !isSaved
                  ? 'border-amber-500/65 bg-amber-500/6 text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 dark:text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-teal-500 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white'
              }`}
            />
          </label>
        </div>

        {isFuel ? (
          <>
            {/* Fuel Fields: Cost & Liters */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span>Tổng tiền (VNĐ)</span>
                  {totalCostNum <= 0 && !isSaved ? (
                    <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                      Cần nhập
                    </span>
                  ) : null}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isSaved}
                  value={totalCostStr}
                  onChange={(e) => handleTotalCostChange(e.target.value)}
                  placeholder="VD: 80000"
                  className={`mt-1 h-10 w-full rounded-xl border px-2.5 font-numeric text-xs font-bold focus:outline-none disabled:opacity-65 ${
                    totalCostNum <= 0 && !isSaved
                      ? 'border-amber-500/80 bg-amber-500/8 text-slate-950 ring-1 ring-amber-500/35 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-950 focus:border-teal-500 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white'
                  }`}
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span>Số lít (L)</span>
                  {litersNum <= 0 && !isSaved ? (
                    <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                      Cần nhập
                    </span>
                  ) : null}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={isSaved}
                  value={litersStr}
                  onChange={(e) => handleLitersChange(e.target.value)}
                  placeholder="VD: 4.23"
                  className={`mt-1 h-10 w-full rounded-xl border px-2.5 font-numeric text-xs font-bold focus:outline-none disabled:opacity-65 ${
                    litersNum <= 0 && !isSaved
                      ? 'border-amber-500/80 bg-amber-500/8 text-teal-700 ring-1 ring-amber-500/35 dark:text-teal-300'
                      : 'border-slate-200 bg-slate-50 text-teal-700 focus:border-teal-500 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-teal-300'
                  }`}
                />
              </label>
            </div>

            {fuelInit.litersAutoCalcPrice && (
              <p className="text-[11px] text-teal-700 dark:text-teal-300">
                Tự tính theo giá{' '}
                <strong className="font-numeric">
                  {formatVnd(fuelInit.litersAutoCalcPrice)}/L
                </strong>{' '}
                ({getFuelGradeLabel(defaultGrade)})
              </p>
            )}

            {/* Unit Price & Full Tank Switch */}
            <div className="grid grid-cols-2 items-end gap-2.5">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Đơn giá (đ/L)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isSaved}
                  value={priceStr}
                  onChange={(e) => handlePriceChange(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-numeric text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-200"
                />
              </label>

              <button
                type="button"
                role="switch"
                aria-checked={isFullTank}
                disabled={isSaved}
                onClick={() => setIsFullTank((v) => !v)}
                className={`flex h-10 items-center justify-between rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-65 cursor-pointer ${
                  isFullTank
                    ? 'border-teal-500/50 bg-teal-500/12 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-400'
                }`}
              >
                <span>Đổ đầy bình</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    isFullTank ? 'bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      isFullTank ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Maintenance Schedule Matcher */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Liên kết lịch bảo dưỡng định kỳ
              </span>
              <select
                disabled={isSaved}
                value={selectedScheduleId}
                onChange={(e) => handleScheduleChange(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
              >
                <optgroup label="Hạng mục định kỳ của xe">
                  {vehicle.schedules.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {sch.name} (mỗi {formatKm(sch.intervalKm)})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Phát sinh ngoài định kỳ">
                  <option value={OTHER_REPAIR_VALUE}>
                    Sửa chữa khác (không đặt lại lịch)
                  </option>
                </optgroup>
              </select>
            </label>

            {matchedScheduleObj && !isSaved && (
              <div className="flex items-center gap-1.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-900 dark:text-sky-200">
                <RotateCcw className="h-3 w-3 shrink-0 text-sky-500" />
                <span>
                  Tự động đặt lại thanh đếm ngược <strong>{matchedScheduleObj.name}</strong> khi lưu.
                </span>
              </div>
            )}

            {/* Maintenance Title & Cost */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span>Hạng mục / Công việc</span>
                  {!maintTitle.trim() && !isSaved && (
                    <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                      Cần nhập
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  disabled={isSaved}
                  value={maintTitle}
                  onChange={(e) => {
                    setMaintTitle(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="VD: Thay nhớt máy"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white"
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span>Chi phí (VNĐ)</span>
                  {maintCostStr.trim() === '' && !isSaved && (
                    <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                      Cần nhập
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isSaved}
                  value={maintCostStr}
                  onChange={(e) => {
                    setMaintCostStr(e.target.value.replace(/[^0-9]/g, ''));
                    setErrorMsg(null);
                  }}
                  placeholder="VD: 150000"
                  className={`mt-1 h-10 w-full rounded-xl border px-2.5 font-numeric text-xs font-bold focus:outline-none disabled:opacity-65 ${
                    maintCostStr.trim() === '' && !isSaved
                      ? 'border-amber-500/80 bg-amber-500/8 text-slate-950 ring-1 ring-amber-500/35 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-950 focus:border-sky-500 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-white'
                  }`}
                />
              </label>
            </div>

            {/* Place / Shop */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Địa điểm / Tiệm sửa (tùy chọn)
              </span>
              <input
                type="text"
                disabled={isSaved}
                value={maintPlace}
                onChange={(e) => setMaintPlace(e.target.value)}
                placeholder="VD: HEAD Honda, Yamaha Town, tiệm gần nhà..."
                className="mt-1 h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 focus:border-sky-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-200"
              />
            </label>
          </>
        )}

        {/* Note */}
        <input
          type="text"
          disabled={isSaved}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ghi chú..."
          aria-label="Ghi chú giao dịch"
          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700 focus:border-teal-500 focus:outline-none disabled:opacity-65 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-200"
        />

        {/* Smart Warning 1: Over-tank liters */}
        {exceedsTank && tankLiters !== null && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            <p>
              Số lít (<strong className="font-numeric">{formatLiters(litersNum, true)}</strong>) vượt dung tích bình{' '}
              <strong className="font-numeric">{formatLiters(tankLiters)}</strong> của {vehicle.model}. Hãy kiểm tra lại.
            </p>
          </div>
        )}

        {/* Smart Warning 2: Lower ODO backfill confirmation */}
        {isLowerOdo && !isSaved && (
          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
            <input
              type="checkbox"
              checked={confirmBackfill}
              onChange={(e) => {
                setConfirmBackfill(e.target.checked);
                setErrorMsg(null);
              }}
              className="mt-0.5 h-4 w-4 accent-amber-500"
            />
            <span>
              ODO (<strong className="font-numeric">{formatKm(typedOdoNum)}</strong>) nhỏ hơn mốc hiện tại ({formatKm(vehicle.currentOdo)}). Xác nhận <strong>nhập bù lịch sử cũ</strong>.
            </span>
          </label>
        )}

        {/* Validation Error */}
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Action Buttons: Save / Dismiss or Saved State */}
        {isSaved ? (
          <button
            type="button"
            disabled
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-default"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Đã lưu vào lịch sử ✓</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-md transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer ${
                isFuel
                  ? 'bg-gradient-to-r from-teal-500 to-sky-500 text-slate-950'
                  : 'bg-gradient-to-r from-sky-500 to-blue-500 text-white'
              }`}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 stroke-[2.6]" />
                  <span>
                    Lưu vào lịch sử
                    {isFuel && totalCostNum > 0
                      ? ` • ${formatVnd(totalCostNum)}`
                      : !isFuel && maintCostStr.trim() !== ''
                        ? ` • ${formatVnd(maintCostNum)}`
                        : ''}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onDismiss}
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Không lưu</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import type {
  FuelGradeKey,
  FuelPriceTable,
  FuelRegion,
} from '../types/motodash';

export const FUEL_PRICE_STALE_MS = 6 * 60 * 60 * 1000; // 6 hours

export const FUEL_GRADE_OPTIONS: {
  key: FuelGradeKey;
  label: string;
  shortDesc: string;
}[] = [
  {
    key: 'RON_95_III',
    label: 'RON 95-III',
    shortDesc: 'Phổ biến nhất cho xe máy',
  },
  {
    key: 'RON_95_V',
    label: 'RON 95-V',
    shortDesc: 'Chuẩn khí thải mức 5 (cao cấp)',
  },
  {
    key: 'E5_RON_92_II',
    label: 'E5 RON 92-II',
    shortDesc: 'Xăng sinh học E5 tiết kiệm',
  },
];

export const FUEL_REGION_OPTIONS: {
  key: FuelRegion;
  label: string;
  shortDesc: string;
}[] = [
  {
    key: 'zone1',
    label: 'Vùng 1',
    shortDesc: 'Gần cảng / kho đầu mối (HN, TP.HCM...)',
  },
  {
    key: 'zone2',
    label: 'Vùng 2',
    shortDesc: 'Xa kho đầu mối (tỉnh miền núi, hải đảo...)',
  },
];

/**
 * Verified Petrolimex reference table (31/12/2026 15:00) used ONLY as an offline-first
 * safety net if the user opens the app for the very first time without internet access.
 */
export const FALLBACK_FUEL_PRICES: FuelPriceTable = {
  items: {
    RON_95_V: {
      key: 'RON_95_V',
      label: 'RON 95-V',
      officialTitle: 'Xăng E10 RON 95-V',
      zone1: 21200,
      zone2: 21620,
    },
    RON_95_III: {
      key: 'RON_95_III',
      label: 'RON 95-III',
      officialTitle: 'Xăng E10 RON 95-III',
      zone1: 18900,
      zone2: 19270,
    },
    E5_RON_92_II: {
      key: 'E5_RON_92_II',
      label: 'E5 RON 92-II',
      officialTitle: 'Xăng E5 RON 92-II',
      zone1: 18140,
      zone2: 18500,
    },
  },
  effectiveDate: '15:00 31/12/2026',
  effectiveIso: '2026-12-31T08:00:00.000Z',
  fetchedAt: '2026-12-31T08:00:00.000Z',
  sourceName: 'Petrolimex Việt Nam (tham chiếu lưu sẵn)',
  sourceUrl: 'https://www.petrolimex.com.vn/',
};

export function getOverrideKey(
  grade: FuelGradeKey,
  region: FuelRegion
): `${FuelGradeKey}_${FuelRegion}` {
  return `${grade}_${region}`;
}

export function getFuelGradeLabel(grade: FuelGradeKey): string {
  return (
    FUEL_GRADE_OPTIONS.find((g) => g.key === grade)?.label ?? 'RON 95-III'
  );
}

export function getFuelRegionLabel(region: FuelRegion): string {
  return region === 'zone2' ? 'Vùng 2' : 'Vùng 1';
}

export function resolveActiveFuelPrice(options: {
  table: FuelPriceTable | null;
  overrides: Partial<Record<`${FuelGradeKey}_${FuelRegion}`, number>>;
  grade: FuelGradeKey;
  region: FuelRegion;
}): {
  price: number;
  listedPrice: number;
  isManualOverride: boolean;
  officialTitle: string;
} {
  const { table, overrides, grade, region } = options;
  const sourceTable = table ?? FALLBACK_FUEL_PRICES;
  const item = sourceTable.items[grade] ?? FALLBACK_FUEL_PRICES.items[grade];
  const listedPrice = region === 'zone2' ? item.zone2 : item.zone1;
  const manual = overrides[getOverrideKey(grade, region)];
  const isManualOverride =
    typeof manual === 'number' && Number.isFinite(manual) && manual > 0;

  return {
    price: isManualOverride ? Math.round(manual) : listedPrice,
    listedPrice,
    isManualOverride,
    officialTitle: item.officialTitle,
  };
}

export function isFuelPriceCacheStale(
  table: FuelPriceTable | null,
  nowMs: number = Date.now()
): boolean {
  if (!table || !table.fetchedAt) return true;
  const fetchedMs = new Date(table.fetchedAt).getTime();
  if (Number.isNaN(fetchedMs)) return true;
  return nowMs - fetchedMs > FUEL_PRICE_STALE_MS;
}

export function formatTimeAgoVi(isoDate?: string | null): string {
  if (!isoDate) return 'chưa cập nhật';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'không rõ';

  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo}/${d.getFullYear()}`;
}

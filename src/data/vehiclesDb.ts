import type {
  CoolingType,
  DefaultScheduleTemplate,
  MaintenanceSchedule,
  VehicleDbSpec,
  VehicleType,
} from '../types/motodash';

const VERIFIED_DATE = '2026-12-31';

export function convertLitersPer100KmToKmPerL(litersPer100Km: number | null): number | null {
  if (litersPer100Km === null || !Number.isFinite(litersPer100Km) || litersPer100Km <= 0) {
    return null;
  }
  return Number((100 / litersPer100Km).toFixed(1));
}

export function buildDefaultSchedules(options: {
  type: VehicleType;
  coolingType: CoolingType;
  engineOilMl: number | null;
  oilSpec: string | null;
  gearOilMl: number | null;
  hasReplaceableOilFilter?: boolean;
}): DefaultScheduleTemplate[] {
  const { type, coolingType, engineOilMl, oilSpec, gearOilMl, hasReplaceableOilFilter } = options;

  const oilVolumeNote = engineOilMl
    ? `Dung tích thay định kỳ ${engineOilMl} ml`
    : 'Kiểm tra vạch thăm nhớt';
  const oilSpecNote = oilSpec ? ` • ${oilSpec}` : '';

  const schedules: DefaultScheduleTemplate[] = [
    {
      id: 'sch-engine-oil',
      name: 'Thay nhớt máy',
      category: 'oil',
      intervalKm: 2000,
      intervalMonths: 3,
      notes: `${oilVolumeNote}${oilSpecNote}`,
    },
  ];

  if (hasReplaceableOilFilter) {
    schedules.push({
      id: 'sch-oil-filter',
      name: 'Thay lọc dầu (lọc nhớt giấy)',
      category: 'filter',
      intervalKm: 4000,
      intervalMonths: 6,
      notes: 'Thay sau mỗi 2 lần thay nhớt máy để bảo vệ động cơ',
    });
  }

  if (type === 'scooter') {
    schedules.push(
      {
        id: 'sch-gear-oil',
        name: 'Thay nhớt láp (dầu truyền động cuối)',
        category: 'oil',
        intervalKm: 6000,
        intervalMonths: 24,
        notes: gearOilMl
          ? `Dung tích sau khi xả: ${gearOilMl} ml theo HDSD chính hãng`
          : 'Kiểm tra dung tích dầu truyền động cuối theo HDSD',
      },
      {
        id: 'sch-cvt-service',
        name: 'Vệ sinh bộ nồi, bi nồi & kiểm tra dây curoa',
        category: 'drivetrain',
        intervalKm: 8000,
        intervalMonths: 12,
        notes: 'Làm sạch bụi bố ba càng, kiểm tra độ mòn bi nồi và mặt dây curoa',
      },
      {
        id: 'sch-drive-belt',
        name: 'Thay dây curoa (đai truyền động)',
        category: 'drivetrain',
        intervalKm: 24000,
        notes: 'Thay sớm hơn nếu dây nứt chân chim hoặc bề rộng mòn quá giới hạn',
      }
    );
  } else {
    schedules.push(
      {
        id: 'sch-chain-lube',
        name: 'Tăng xích & vệ sinh dưỡng sên',
        category: 'drivetrain',
        intervalKm: 1000,
        intervalMonths: 1,
        notes: 'Kiểm tra độ chùng xích (25–35 mm) và bôi trơn định kỳ',
      },
      {
        id: 'sch-sprocket-chain',
        name: 'Thay bộ nhông sên dĩa (NSD)',
        category: 'drivetrain',
        intervalKm: 15000,
        notes: 'Kiểm tra độ nhọn răng đĩa và độ giãn đều của xích tải',
      }
    );
  }

  schedules.push(
    {
      id: 'sch-air-filter',
      name: 'Thay lọc gió động cơ',
      category: 'filter',
      intervalKm: 12000,
      intervalMonths: 12,
      notes: 'Thay sớm hơn nếu thường xuyên di chuyển đường bụi hoặc mưa ngập',
    },
    {
      id: 'sch-spark-plug',
      name: 'Kiểm tra / Thay bugi',
      category: 'spark',
      intervalKm: 8000,
      intervalMonths: 12,
      notes: 'Đảm bảo đánh lửa ổn định và giữ mức tiêu hao nhiên liệu tối ưu',
    },
    {
      id: 'sch-brake-tire',
      name: 'Kiểm tra má phanh & áp suất lốp',
      category: 'brake',
      intervalKm: 6000,
      intervalMonths: 6,
      notes: 'Kiểm tra độ dày má phanh trước/sau và vạch mòn lốp',
    }
  );

  if (coolingType === 'liquid') {
    schedules.push({
      id: 'sch-coolant',
      name: 'Thay nước làm mát',
      category: 'cooling',
      intervalKm: 12000,
      intervalMonths: 24,
      notes: 'Kiểm tra bình nước phụ định kỳ và dùng dung dịch làm mát pha sẵn chính hãng',
    });
  }

  return schedules;
}

export function instantiateSchedulesFromTemplates(
  templates: DefaultScheduleTemplate[],
  currentOdo: number,
  todayIso: string = new Date().toISOString().slice(0, 10)
): MaintenanceSchedule[] {
  return templates.map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    intervalKm: tpl.intervalKm,
    intervalMonths: tpl.intervalMonths,
    lastDoneOdo: currentOdo,
    lastDoneDate: todayIso,
    enabled: true,
    notes: tpl.notes,
  }));
}

interface RawVehicleSpecInput {
  id: string;
  brand: string;
  modelGroup: string;
  model: string;
  yearLabel: string;
  sortYear: number;
  yearVersion: string;
  diffTag: string;
  badge?: string | null;
  type: VehicleType;
  fuelTankLiters: number | null;
  engineOilMl: number | null;
  oilSpec: string | null;
  gearOilMl: number | null;
  fuelConsumptionPer100Km: number | null;
  coolingType: CoolingType;
  hasReplaceableOilFilter?: boolean;
  sourceUrl: string;
  manualUrl?: string | null;
  specNotes?: string;
}

function makeSpec(input: RawVehicleSpecInput): VehicleDbSpec {
  return {
    ...input,
    badge: input.badge ?? null,
    benchmarkKmPerL: convertLitersPer100KmToKmPerL(input.fuelConsumptionPer100Km),
    defaultSchedules: buildDefaultSchedules({
      type: input.type,
      coolingType: input.coolingType,
      engineOilMl: input.engineOilMl,
      oilSpec: input.oilSpec,
      gearOilMl: input.gearOilMl,
      hasReplaceableOilFilter: input.hasReplaceableOilFilter,
    }),
    verifiedDate: VERIFIED_DATE,
  };
}

/**
 * Multi-generation verified motorcycle database (Batch 1 — Official Vietnam Sources).
 * Strictly verified on honda.com.vn, cdn.honda.com.vn (official HDSD PDFs),
 * yamaha-motor.com.vn, and library.ymcapps.net (official Yamaha VN Owner's Manuals).
 * No 2027 model is fabricated when not officially released in Vietnam.
 */
export const VEHICLES_DB: VehicleDbSpec[] = [
  // =========================================================================
  // HONDA — XE TAY GA (SCOOTER)
  // =========================================================================

  // --- 1. Honda SH Mode 125 (Official 2027 released 18/09/2026) ---
  makeSpec({
    id: 'honda-sh-mode-2027',
    brand: 'Honda',
    modelGroup: 'SH Mode 125',
    model: 'SH Mode 125 (2027)',
    yearLabel: '2027',
    sortYear: 2027,
    yearVersion: 'Đời 2027 • TFT 4.2", eSP+ 4 van EURO 4',
    diffTag: '2027 • TFT 4.2", USB-C, eSP+ 4 van',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 5.6,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 120,
    fuelConsumptionPer100Km: 2.16,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/sh-mode-125',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2026/7kXfgHya3T54I9eO7S9D.pdf',
    specNotes:
      'Phiên bản 2027 ra mắt 18/09/2026 (màn hình TFT 4.2", USB-C, EURO 4). Dung tích bình xăng, nhớt máy sau xả (0,8 L) & nhớt láp (0,12 L) giữ nguyên như đời tiền nhiệm, đã đối chiếu HDSD 2027 trang 198.',
  }),
  makeSpec({
    id: 'honda-sh-mode-2023-2024',
    brand: 'Honda',
    modelGroup: 'SH Mode 125',
    model: 'SH Mode 125 (2023–2024)',
    yearLabel: '2023–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2023–2024 • eSP+ 4 van, đồng hồ Analog-LCD',
    diffTag: '2023–2024 • eSP+ 4 van, Smartkey',
    type: 'scooter',
    fuelTankLiters: 5.6,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+/SJ+)',
    gearOilMl: 120,
    fuelConsumptionPer100Km: 2.16,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/XkqWr6zDGQt0KqEUDAYg.pdf',
    specNotes:
      'Động cơ eSP+ 4 van 124,8 cm³ làm mát dung dịch; dung tích bình xăng 5,6 L, nhớt máy 0,8 L sau xả, nhớt láp 120 ml (HVN liệt kê HDSD 2023 & 2024).',
  }),
  makeSpec({
    id: 'honda-sh-mode-2020-2022',
    brand: 'Honda',
    modelGroup: 'SH Mode 125',
    model: 'SH Mode 125 (2020–2022)',
    yearLabel: '2020–2022',
    sortYear: 2022,
    yearVersion: 'Đời 2020–2022 • eSP+ 4 van thế hệ đầu',
    diffTag: '2020–2022 • eSP+ 4 van đời đầu',
    type: 'scooter',
    fuelTankLiters: 5.6,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+)',
    gearOilMl: 120,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/ipcSi61wzcQkWHMiFpw9.pdf',
    specNotes:
      'Đối chiếu HDSD Sh mode 2020 & 2022: 124,8 cm³, bình xăng 5,6 L, nhớt máy sau xả 0,8 L (0,85 L vệ sinh lưới lọc), nhớt láp 120 ml, hệ thống làm mát 0,50 L. Mức tiêu hao công bố riêng của đời 2020–2022 không còn hiển thị trên trang sản phẩm hiện hành.',
  }),

  // --- 2. Honda Vision (Latest verified: 2026; NO 2027 released yet) ---
  makeSpec({
    id: 'honda-vision-2026',
    brand: 'Honda',
    modelGroup: 'Vision',
    model: 'Vision (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • 110cc eSP, bình xăng 4,8 L',
    diffTag: '2026 • 109,5cc eSP, bình 4,8 L',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 4.8,
    engineOilMl: 650,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 70,
    fuelConsumptionPer100Km: 1.82,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/vision',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/December2025/FgO9EU07CB768QM5Adl7.pdf',
    specNotes:
      'Phiên bản mới nhất trên honda.com.vn (chưa ra mắt đời 2027). Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu HDSD Vision 2026 (bình xăng 4,8 L, nhớt máy sau xả 0,65 L, nhớt láp 70 ml).',
  }),
  makeSpec({
    id: 'honda-vision-2025',
    brand: 'Honda',
    modelGroup: 'Vision',
    model: 'Vision (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • 110cc eSP, cổng sạc USB-C',
    diffTag: '2025 • 109,5cc eSP, cổng USB-C',
    type: 'scooter',
    fuelTankLiters: 4.8,
    engineOilMl: 650,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 70,
    fuelConsumptionPer100Km: 1.82,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/vision',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/December2025/FgO9EU07CB768QM5Adl7.pdf',
    specNotes:
      'Thông số động cơ 109,5 cm³, bình xăng 4,8 L, nhớt máy 650 ml & nhớt láp 70 ml tương đồng bản 2026 (HDSD Vision 2025 có trên cổng HDSD Honda VN).',
  }),
  makeSpec({
    id: 'honda-vision-2023-2024',
    brand: 'Honda',
    modelGroup: 'Vision',
    model: 'Vision (2023–2024)',
    yearLabel: '2023–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2023–2024 • Khung eSAF, bình 4,9 L',
    diffTag: '2023–2024 • Bình 4,9 L, Cổ điển/Thể thao',
    type: 'scooter',
    fuelTankLiters: 4.9,
    engineOilMl: 650,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 70,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/KV4oh5W47Rrx9qOoVIPW.pdf',
    specNotes:
      'Đối chiếu HDSD Vision 2023 & Vision cổ điển 2024: dung tích bình xăng 4,9 L (khác 4,8 L bản 2025–2026), nhớt máy sau xả 0,65 L, nhớt láp 70 ml.',
  }),
  makeSpec({
    id: 'honda-vision-2020-2022',
    brand: 'Honda',
    modelGroup: 'Vision',
    model: 'Vision (2020–2022)',
    yearLabel: '2020–2022',
    sortYear: 2022,
    yearVersion: 'Đời 2020–2022 • 109,5cc eSAF thế hệ đầu',
    diffTag: '2020–2022 • Khung eSAF đời đầu, bình 4,9 L',
    type: 'scooter',
    fuelTankLiters: 4.9,
    engineOilMl: 650,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+)',
    gearOilMl: 70,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/VHp2KC4V1F29U9TVzmzW.pdf',
    specNotes:
      'Đối chiếu HDSD Vision 2020: 109,5 cm³, bình xăng 4,9 L, nhớt máy sau xả 0,65 L (0,7 L vệ sinh lưới lọc), nhớt láp 70 ml.',
  }),
  makeSpec({
    id: 'honda-vision-2019',
    brand: 'Honda',
    modelGroup: 'Vision',
    model: 'Vision (2019 & trước đó)',
    yearLabel: '2019',
    sortYear: 2019,
    yearVersion: 'Đời 2019 • 108,2cc eSP cũ, bình 5,2 L',
    diffTag: '2019 • 108,2cc, bình 5,2 L, láp 100 ml',
    type: 'scooter',
    fuelTankLiters: 5.2,
    engineOilMl: 700,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+)',
    gearOilMl: 100,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/vax6VIxISbzWmEpEfkZX.pdf',
    specNotes:
      'Khác biệt lớn so với Vision 2020+: đối chiếu HDSD Vision 2019 ghi động cơ 108,2 cm³, bình xăng lớn 5,2 L, nhớt máy sau xả 0,7 L (700 ml), nhớt láp sau xả 0,10 L (100 ml).',
  }),

  // --- 3. Honda Air Blade (Latest verified: 2026; NO 2027 released yet) ---
  makeSpec({
    id: 'honda-air-blade-160-2026',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 160 (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • 160cc eSP+ 4 van ABS',
    diffTag: '2026 • 160cc eSP+ 4 van, láp 130 ml',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 130,
    fuelConsumptionPer100Km: 2.23,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/November2025/yGA1ooMcYBDaX4NEkfnH.pdf',
    specNotes:
      'Phiên bản mới nhất trên honda.com.vn (chưa ra mắt đời 2027). Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu phiên bản 2026: 156,9 cm³, bình 4,4 L, nhớt máy 800 ml, nhớt láp 130 ml (HDSD trang 148).',
  }),
  makeSpec({
    id: 'honda-air-blade-125-2026',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 125 (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • 125cc eSP+ 4 van',
    diffTag: '2026 • 125cc eSP+ 4 van, láp 130 ml',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 130,
    fuelConsumptionPer100Km: 2.12,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125?version=89',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/November2025/yGA1ooMcYBDaX4NEkfnH.pdf',
    specNotes:
      'Phiên bản mới nhất trên honda.com.vn (chưa ra mắt đời 2027). Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu phiên bản 2026: 124,8 cm³, 2,12 L/100km, nhớt láp 130 ml.',
  }),
  makeSpec({
    id: 'honda-air-blade-160-2025',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 160 (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • 160cc eSP+ 4 van',
    diffTag: '2025 • 160cc eSP+ 4 van, ABS',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 130,
    fuelConsumptionPer100Km: 2.23,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/November2025/yGA1ooMcYBDaX4NEkfnH.pdf',
    specNotes:
      'Thông số động cơ 156,9 cm³, bình xăng 4,4 L, nhớt máy 800 ml & nhớt láp 130 ml tương đồng bản 2026 (HDSD Air Blade 2025 có trên cổng HDSD Honda VN).',
  }),
  makeSpec({
    id: 'honda-air-blade-125-2025',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 125 (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • 125cc eSP+ 4 van',
    diffTag: '2025 • 125cc eSP+ 4 van',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 130,
    fuelConsumptionPer100Km: 2.12,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125?version=89',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/November2025/yGA1ooMcYBDaX4NEkfnH.pdf',
    specNotes:
      'Thông số động cơ 124,8 cm³, bình xăng 4,4 L, nhớt máy 800 ml & nhớt láp 130 ml tương đồng bản 2026.',
  }),
  makeSpec({
    id: 'honda-air-blade-2022-2024',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 125 / 160 (2022–2024)',
    yearLabel: '2022–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2022–2024 • eSP+ 4 van đời đầu',
    diffTag: '2022–2024 • 125/160cc eSP+ 4 van, láp 130 ml',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 130,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/H39zwGZhFHhN3CcmTXJi.pdf',
    specNotes:
      'Đối chiếu HDSD Air Blade 2022 (thế hệ đầu nâng lên eSP+ 4 van 125 & 160): bình xăng 4,4 L, nhớt máy 800 ml, nhớt láp tăng lên 130 ml, dung dịch làm mát 0,37 L (125) / 0,48 L (160).',
  }),
  makeSpec({
    id: 'honda-air-blade-2020-2021',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 125 / 150 (2020–2021)',
    yearLabel: '2020–2021',
    sortYear: 2021,
    yearVersion: 'Đời 2020–2021 • 125/150cc eSP 2 van',
    diffTag: '2020–2021 • 150cc/125cc eSP 2 van, láp 120 ml',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+)',
    gearOilMl: 120,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/KsbtdsMhf5JfTvDD5u2p.pdf',
    specNotes:
      'Đối chiếu HDSD Air Blade 2020 & Giới hạn 2021: động cơ eSP 2 van 124,9 cm³ / 149,3 cm³ (150cc), bình xăng 4,4 L, nhớt máy 800 ml, nhớt láp sau xả 120 ml (ít hơn đời 2022+ 10 ml).',
  }),
  makeSpec({
    id: 'honda-air-blade-2018-2019',
    brand: 'Honda',
    modelGroup: 'Air Blade',
    model: 'Air Blade 125 (2018–2019)',
    yearLabel: '2018–2019',
    sortYear: 2019,
    yearVersion: 'Đời 2018–2019 • 125cc eSP 2 van Smartkey',
    diffTag: '2018–2019 • 125cc eSP 2 van, láp 120 ml',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SG+)',
    gearOilMl: 120,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/B0VD93IIY6UF0JGPMJOl.pdf',
    specNotes:
      'Đối chiếu HDSD Air Blade 2018: 124,9 cm³ eSP 2 van, bình xăng 4,4 L, nhớt máy sau xả 0,8 L, nhớt láp sau xả 120 ml, dung dịch làm mát 0,45 L.',
  }),

  // --- 4. Honda LEAD 125 (Latest verified: 2026; ONLY 2026 exists on HVN HDSD) ---
  makeSpec({
    id: 'honda-lead-abs-2026',
    brand: 'Honda',
    modelGroup: 'LEAD 125',
    model: 'LEAD 125 ABS (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • LEAD ABS, eSP+ 4 van',
    diffTag: '2026 • Phanh ABS, eSP+ 4 van, láp 90 ml',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 6.0,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: 90,
    fuelConsumptionPer100Km: 2.1,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/lead-abs',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/November2025/a1ImE0kmkoA3Vj3r5eVr.pdf',
    specNotes:
      'Phiên bản mới nhất trên honda.com.vn (chưa ra mắt đời 2027; cổng HDSD Honda VN hiện chỉ lưu bản LEAD ABS 2026). Bình xăng 6,0 L, nhớt máy sau xả 0,8 L (0,85 L tháo lọc lưới), nhớt láp 90 ml (HDSD trang 156).',
  }),

  // =========================================================================
  // HONDA — XE SỐ (UNDERBONE)
  // =========================================================================

  // --- 5. Honda Wave Alpha 110 (Latest verified: 2025; NO 2026/2027 yet) ---
  makeSpec({
    id: 'honda-wave-alpha-2025',
    brand: 'Honda',
    modelGroup: 'Wave Alpha 110',
    model: 'Wave Alpha 110 (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • 110cc Cổ điển / Tiêu chuẩn',
    diffTag: '2025 • 109,2cc, API SJ+, tem màu mới',
    badge: 'Mới nhất',
    type: 'underbone',
    fuelTankLiters: 3.7,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.72,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/wave-alpha-110',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/PIcp8XLSxQmsi5X5Twsy.pdf',
    specNotes:
      'Đời mới nhất trên cổng HDSD Honda VN (chưa có bản 2026/2027). Thông số kỹ thuật giữ nguyên như đời tiền nhiệm, đã đối chiếu HDSD Wave Alpha phiên bản cổ điển 2025: 3,7 L xăng, nhớt máy sau xả 0,8 L.',
  }),
  makeSpec({
    id: 'honda-wave-alpha-2023-2024',
    brand: 'Honda',
    modelGroup: 'Wave Alpha 110',
    model: 'Wave Alpha 110 (2023–2024)',
    yearLabel: '2023–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2023–2024 • 110cc chế hòa khí',
    diffTag: '2023–2024 • 109,1cc, đèn luôn sáng',
    type: 'underbone',
    fuelTankLiters: 3.7,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-30 (API SG+/SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.72,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/wave-alpha-110',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/P8qeKg7vdU5RIqpRvC4v.pdf',
    specNotes:
      'Đối chiếu HDSD Wave Alpha 2023 & 2024: bình xăng 3,7 L, nhớt máy sau xả 0,8 L (rã máy 1,0 L), làm mát không khí.',
  }),

  // --- 6. Honda Future 125 FI (Latest verified: 2026; NO 2027 yet) ---
  makeSpec({
    id: 'honda-future-125-fi-2026',
    brand: 'Honda',
    modelGroup: 'Future 125 FI',
    model: 'Future 125 FI (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • 125cc PGM-FI',
    diffTag: '2026 • 124,9cc PGM-FI, phối màu mới',
    badge: 'Mới nhất',
    type: 'underbone',
    fuelTankLiters: 4.6,
    engineOilMl: 700,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.47,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/future-125-fi',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/October2025/4S8C4gHZTWoGUUdFaj0K.pdf',
    specNotes:
      'Phiên bản mới nhất trên honda.com.vn (chưa ra mắt đời 2027). Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu HDSD Future 125 FI 2026: bình xăng 4,6 L, nhớt máy sau xả 0,7 L.',
  }),
  makeSpec({
    id: 'honda-future-125-fi-2025',
    brand: 'Honda',
    modelGroup: 'Future 125 FI',
    model: 'Future 125 FI (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • 125cc PGM-FI',
    diffTag: '2025 • 124,9cc PGM-FI, 1,47 L/100km',
    type: 'underbone',
    fuelTankLiters: 4.6,
    engineOilMl: 700,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.47,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/future-125-fi',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/October2025/4S8C4gHZTWoGUUdFaj0K.pdf',
    specNotes:
      'HDSD Future 125 FI 2025 có trên cổng HDSD Honda VN; thông số bình xăng 4,6 L & nhớt máy sau xả 700 ml giống bản 2026.',
  }),
  makeSpec({
    id: 'honda-future-125-fi-2022-2024',
    brand: 'Honda',
    modelGroup: 'Future 125 FI',
    model: 'Future 125 FI (2022–2024)',
    yearLabel: '2022–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2022–2024 • 125cc PGM-FI',
    diffTag: '2022–2024 • 124,9cc PGM-FI, API SG+',
    type: 'underbone',
    fuelTankLiters: 4.6,
    engineOilMl: 700,
    oilSpec: 'JASO MA • SAE 10W-30 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/itn9YoNXl6STLMdBNUri.pdf',
    specNotes:
      'Đối chiếu HDSD Future 125 FI 2022: 124,9 cm³, bình xăng 4,6 L, nhớt máy sau xả 0,7 L (rã máy 0,9 L), làm mát không khí.',
  }),

  // =========================================================================
  // HONDA — XE CÔN TAY (MANUAL)
  // =========================================================================

  // --- 7. Honda Winner X / WINNER R (Latest verified: WINNER R 2026; NO 2027 yet) ---
  makeSpec({
    id: 'honda-winner-r-2026',
    brand: 'Honda',
    modelGroup: 'Winner X / WINNER R',
    model: 'WINNER R (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • Thế hệ mới kế nhiệm Winner X',
    diffTag: '2026 • WINNER R thế hệ mới, chuẩn UDC',
    badge: 'Mới nhất',
    type: 'manual',
    fuelTankLiters: 4.5,
    engineOilMl: 1100,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 2.59,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/winner-r',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/im0nZUX5oUFckKyXnVNi.pdf',
    specNotes:
      'Thế hệ mới kế nhiệm Winner X trên honda.com.vn (chưa ra mắt đời 2027). Bình xăng 4,5 L, nhớt máy sau xả 1,1 L (rã máy 1,3 L). Mức 2,59 L/100km đo theo phương pháp UDC mới.',
  }),
  makeSpec({
    id: 'honda-winner-x-2024',
    brand: 'Honda',
    modelGroup: 'Winner X / WINNER R',
    model: 'Winner X (2024)',
    yearLabel: '2024',
    sortYear: 2024,
    yearVersion: 'Đời 2024 • Bộ ly hợp chống trượt 2 chiều',
    diffTag: '2024 • Ly hợp chống trượt 2 chiều, 1,98 L/100km',
    type: 'manual',
    fuelTankLiters: 4.5,
    engineOilMl: 1100,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.98,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/san-pham/winner-r',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/March2024/MXrG2Dth6vRvU7B9bK4a.pdf',
    specNotes:
      'Đối chiếu HDSD Winner X 2024 (bình xăng 4,5 L, nhớt máy sau xả 1,1 L) và ghi chú chính thức của Honda VN trên trang WINNER R về mức tiêu thụ đời trước 1,98 L/100km.',
  }),
  makeSpec({
    id: 'honda-winner-x-2022-2023',
    brand: 'Honda',
    modelGroup: 'Winner X / WINNER R',
    model: 'Winner X V3 (2022–2023)',
    yearLabel: '2022–2023',
    sortYear: 2023,
    yearVersion: 'Đời 2022–2023 • V3 Smartkey, ống xả hạ góc',
    diffTag: '2022–2023 • V3 Smartkey, két nước 0,57 L',
    type: 'manual',
    fuelTankLiters: 4.5,
    engineOilMl: 1100,
    oilSpec: 'JASO MA • SAE 10W-30 (API SJ+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/Dmypet24ei4NgR6sviCL.pdf',
    specNotes:
      'Đối chiếu HDSD Winner X 2022 (mã KC440/KC441): 149,1 cm³, bình xăng 4,5 L, nhớt máy sau xả 1,1 L, hệ thống làm mát 0,57 L.',
  }),
  makeSpec({
    id: 'honda-winner-x-2019-2021',
    brand: 'Honda',
    modelGroup: 'Winner X / WINNER R',
    model: 'Winner X V2 (2019–2021)',
    yearLabel: '2019–2021',
    sortYear: 2021,
    yearVersion: 'Đời 2019–2021 • V2 đời đầu, chìa khóa cơ',
    diffTag: '2019–2021 • V2 đời đầu, két nước 0,62 L',
    type: 'manual',
    fuelTankLiters: 4.5,
    engineOilMl: 1100,
    oilSpec: 'JASO MA • SAE 10W-30 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    sourceUrl: 'https://www.honda.com.vn/xe-may/dich-vu-sau-ban-hang/huong-dan-su-dung',
    manualUrl: 'https://cdn.honda.com.vn/motorbike-manual/September2025/zmFQ2MAhng6cq9HFpQu0.pdf',
    specNotes:
      'Đối chiếu HDSD Winner X 2019 & 2020: 149,1 cm³, bình xăng 4,5 L, nhớt máy sau xả 1,1 L, hệ thống làm mát 0,62 L.',
  }),

  // =========================================================================
  // YAMAHA — XE TAY GA (SCOOTER)
  // =========================================================================

  // --- 8. Yamaha Grande (Latest HDSD: 2026; website lists 2025; NO 2027 yet) ---
  makeSpec({
    id: 'yamaha-grande-2026',
    brand: 'Yamaha',
    modelGroup: 'Grande',
    model: 'Grande Hybrid (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • Blue Core Hybrid (HDSD 2026)',
    diffTag: '2026 • Blue Core Hybrid, bình 4,0 L, láp 100 ml',
    badge: 'Mới nhất',
    type: 'scooter',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-40 (Yamalube Blue Core)',
    gearOilMl: 100,
    fuelConsumptionPer100Km: 1.73,
    coolingType: 'air',
    sourceUrl: 'https://yamaha-motor.com.vn/xe/grande-phien-ban-tieu-chuan-mau-moi-nhat-2025-bjjd/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BJJ-F8199-V1_20.pdf',
    specNotes:
      'Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu HDSD NOZZA GRANDE 2026 (BJJ-F8199-V1): bình xăng 4,0 L, thay dầu định kỳ 800 ml, dầu truyền động cuối 100 ml. Chưa ra mắt bản 2027.',
  }),
  makeSpec({
    id: 'yamaha-grande-2025',
    brand: 'Yamaha',
    modelGroup: 'Grande',
    model: 'Grande Hybrid (2025)',
    yearLabel: '2025',
    sortYear: 2025,
    yearVersion: 'Đời 2025 • Blue Core Hybrid (Web Yamaha VN)',
    diffTag: '2025 • Hybrid Gen 2, 1,73 L/100km',
    type: 'scooter',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-40 (Yamalube Blue Core)',
    gearOilMl: 100,
    fuelConsumptionPer100Km: 1.73,
    coolingType: 'air',
    sourceUrl: 'https://yamaha-motor.com.vn/xe/grande-phien-ban-tieu-chuan-mau-moi-nhat-2025-bjjd/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BJJ-F8199-V1_20.pdf',
    specNotes:
      'Đối chiếu trực tiếp yamaha-motor.com.vn (4,0 L xăng, tổng dầu 0,84 L, 1,73 L/100km) và HDSD BJJ-F8199-V1 (thay dầu định kỳ 0,80 L, dầu láp 100 ml).',
  }),
  makeSpec({
    id: 'yamaha-grande-2022-2024',
    brand: 'Yamaha',
    modelGroup: 'Grande',
    model: 'Grande Hybrid (2022–2024)',
    yearLabel: '2022–2024',
    sortYear: 2024,
    yearVersion: 'Đời 2022–2024 • All-New Hybrid thế hệ 2',
    diffTag: '2022–2024 • All-New, bình 4,0 L, láp 100 ml',
    type: 'scooter',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-40 (API SG+)',
    gearOilMl: 100,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://library.ymcapps.net/library/om/app/index.html?baseCode=666N&langId=20',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BJJ-F8199-V0_20.pdf',
    specNotes:
      'Đối chiếu HDSD NOZZA GRANDE 2022–2024 (BJJ-F8199-V0): thiết kế All-New, bình xăng 4,0 L, thay dầu định kỳ 800 ml, dầu truyền động cuối 100 ml.',
  }),
  makeSpec({
    id: 'yamaha-grande-2020-2021',
    brand: 'Yamaha',
    modelGroup: 'Grande',
    model: 'Grande Hybrid (2020–2021)',
    yearLabel: '2020–2021',
    sortYear: 2021,
    yearVersion: 'Đời 2020–2021 • Hybrid thế hệ 1, bình 4,4 L',
    diffTag: '2020–2021 • Hybrid G1, bình 4,4 L, láp 110 ml',
    type: 'scooter',
    fuelTankLiters: 4.4,
    engineOilMl: 800,
    oilSpec: 'JASO MB • SAE 10W-40 (API SG+)',
    gearOilMl: 110,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://library.ymcapps.net/library/om/app/index.html?baseCode=666N&langId=20',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/B8A-F8199-V0_20.pdf',
    specNotes:
      'Khác biệt so với Grande 2022+: đối chiếu HDSD B8A-F8199-V0 ghi bình xăng 4,4 L (lớn hơn 0,4 L), thay dầu máy 800 ml, dầu hộp truyền động cuối 0,11 L (110 ml).',
  }),

  // =========================================================================
  // YAMAHA — XE SỐ (UNDERBONE)
  // =========================================================================

  // --- 9. Yamaha Sirius & Sirius FI (Latest HDSD: 2026; NO 2027 yet) ---
  makeSpec({
    id: 'yamaha-sirius-fi-2026',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius FI (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • Phun xăng điện tử FI (HDSD 2026)',
    diffTag: '2026 • Sirius FI 114cc, 1,65 L/100km',
    badge: 'Mới nhất',
    type: 'underbone',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.65,
    coolingType: 'air',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://yamaha-motor.com.vn/xe/sirius-fi-phien-ban-phanh-co-mau-moi-2025-bsaf/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BSA-F8199-VA_20.pdf',
    specNotes:
      'Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu HDSD SIRIUS FI 2026 (BSA-F8199-VA): bình xăng 4,0 L, thay dầu 800 ml (850 ml khi thay lọc dầu giấy). Chưa ra mắt bản 2027.',
  }),
  makeSpec({
    id: 'yamaha-sirius-carb-2026',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius Chế hòa khí (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • Chế hòa khí 110cc (HDSD 2026)',
    diffTag: '2026 • Chế hòa khí 110cc, bình 4,2 L',
    badge: 'Mới nhất',
    type: 'underbone',
    fuelTankLiters: 4.2,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 2.08,
    coolingType: 'air',
    sourceUrl: 'https://yamaha-motor.com.vn/xe/sirius-rc-phien-ban-vanh-duc-mau-moi-2025-bgyf-g/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BGY-F8199-V0_20.pdf',
    specNotes:
      'Thông số kỹ thuật giữ nguyên như đời 2025, đã đối chiếu HDSD SIRIUS CARB 2026 (BGY-F8199-V0): thay dầu định kỳ 800 ml (tổng 1,0 L), bình xăng 4,2 L trên web Yamaha VN. Chưa có bản 2027.',
  }),
  makeSpec({
    id: 'yamaha-sirius-fi-2023-2025',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius FI (2023–2025)',
    yearLabel: '2023–2025',
    sortYear: 2025,
    yearVersion: 'Đời 2023–2025 • Phun xăng điện tử FI',
    diffTag: '2023–2025 • Sirius FI, có lọc dầu giấy',
    type: 'underbone',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 1.65,
    coolingType: 'air',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://yamaha-motor.com.vn/xe/sirius-fi-phien-ban-phanh-co-mau-moi-2025-bsaf/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BSA-F8199-VA_20.pdf',
    specNotes:
      'Đối chiếu web Yamaha VN 2025 & HDSD BSA-F8199-VA: bình xăng 4,0 L, thay dầu 800 ml (850 ml khi thay lọc dầu), 1,65 L/100km.',
  }),
  makeSpec({
    id: 'yamaha-sirius-carb-2020-2025',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius RC Chế hòa khí (2020–2025)',
    yearLabel: '2020–2025',
    sortYear: 2025,
    yearVersion: 'Đời 2020–2025 • Chế hòa khí 110cc',
    diffTag: '2020–2025 • Chế hòa khí, 2,08 L/100km',
    type: 'underbone',
    fuelTankLiters: 4.2,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 2.08,
    coolingType: 'air',
    sourceUrl: 'https://yamaha-motor.com.vn/xe/sirius-rc-phien-ban-vanh-duc-mau-moi-2025-bgyf-g/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BGY-F8199-V0_20.pdf',
    specNotes:
      'Đối chiếu web Yamaha VN 2025 & HDSD BGY-F8199-V0: bình xăng 4,2 L, thay dầu 800 ml, không dùng lọc nhớt giấy rời.',
  }),
  makeSpec({
    id: 'yamaha-sirius-fi-2017-2022',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius FI (2017–2022)',
    yearLabel: '2017–2022',
    sortYear: 2022,
    yearVersion: 'Đời 2017–2022 • FI thế hệ trước',
    diffTag: '2017–2022 • Sirius FI 114cc, API SF+/SG+',
    type: 'underbone',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SF+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://library.ymcapps.net/library/om/app/index.html?baseCode=666N&langId=20',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/1FC-F8199-V3_20.pdf',
    specNotes:
      'Đối chiếu HDSD 1FC-F8199-V2/V3 & BSA-F8199-V0: 113,7 cm³, bình xăng 4,0 L, thay dầu 800 ml (850 ml khi thay lọc dầu).',
  }),
  makeSpec({
    id: 'yamaha-sirius-carb-2017-2019',
    brand: 'Yamaha',
    modelGroup: 'Sirius / Sirius FI',
    model: 'Sirius Chế hòa khí (2017–2019)',
    yearLabel: '2017–2019',
    sortYear: 2019,
    yearVersion: 'Đời 2017–2019 • Chế hòa khí, bình 4,0 L',
    diffTag: '2017–2019 • Chế hòa khí, bình 4,0 L',
    type: 'underbone',
    fuelTankLiters: 4.0,
    engineOilMl: 800,
    oilSpec: 'JASO MA • SAE 10W-40 (API SF+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'air',
    sourceUrl: 'https://library.ymcapps.net/library/om/app/index.html?baseCode=666N&langId=20',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/B6A-F8199-V0_20.pdf',
    specNotes:
      'Đối chiếu HDSD B6A-F8199-V0 (2017–2019): bình xăng 4,0 L (khác 4,2 L đời sau), thay dầu định kỳ 800 ml, tổng dung tích 1,0 L.',
  }),

  // =========================================================================
  // YAMAHA — XE CÔN TAY (MANUAL)
  // =========================================================================

  // --- 10. Yamaha Exciter 155 VVA (Latest verified: 2026 TCS; NO 2027 yet) ---
  makeSpec({
    id: 'yamaha-exciter-155-2026',
    brand: 'Yamaha',
    modelGroup: 'Exciter 155 VVA',
    model: 'Exciter 155 VVA TCS (2026)',
    yearLabel: '2026',
    sortYear: 2026,
    yearVersion: 'Đời 2026 • Kiểm soát lực kéo TCS + ABS',
    diffTag: '2026 • TCS + ABS, VVA 155cc',
    badge: 'Mới nhất',
    type: 'manual',
    fuelTankLiters: 5.4,
    engineOilMl: 850,
    oilSpec: 'JASO MA / MA2 • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 2.07,
    coolingType: 'liquid',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://yamaha-motor.com.vn/xe/exciter-155-vva-tcs-phien-ban-monster-d199/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/D19-F8199-V0_20.pdf',
    specNotes:
      'Phiên bản mới nhất 2026 có hệ thống kiểm soát lực kéo TCS (chưa ra mắt đời 2027). Thông số kỹ thuật bình xăng (5,4 L) & nhớt máy (850 ml / 950 ml khi thay lọc dầu) giữ nguyên như đời tiền nhiệm, đã đối chiếu phiên bản 2026.',
  }),
  makeSpec({
    id: 'yamaha-exciter-155-2024-2025',
    brand: 'Yamaha',
    modelGroup: 'Exciter 155 VVA',
    model: 'Exciter 155 VVA ABS (2024–2025)',
    yearLabel: '2024–2025',
    sortYear: 2025,
    yearVersion: 'Đời 2024–2025 • Bổ sung phanh ABS',
    diffTag: '2024–2025 • Bản ABS, 2,07 L/100km',
    type: 'manual',
    fuelTankLiters: 5.4,
    engineOilMl: 850,
    oilSpec: 'JASO MA / MA2 • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: 2.07,
    coolingType: 'liquid',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://yamaha-motor.com.vn/xe/exciter-155-vva-phien-ban-tieu-chuan-mau-moi-b5vj/',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/BNV-F8199-V0_20.pdf',
    specNotes:
      'Đối chiếu web Yamaha VN 2025 & HDSD BNV-F8199-V0: bình xăng 5,4 L, thay dầu định kỳ 850 ml (950 ml khi thay lọc dầu giấy), 2,07 L/100km.',
  }),
  makeSpec({
    id: 'yamaha-exciter-155-2021-2023',
    brand: 'Yamaha',
    modelGroup: 'Exciter 155 VVA',
    model: 'Exciter 155 VVA (2021–2023)',
    yearLabel: '2021–2023',
    sortYear: 2023,
    yearVersion: 'Đời 2021–2023 • VVA 155cc đời đầu (chưa ABS)',
    diffTag: '2021–2023 • VVA đời đầu, bình 5,4 L',
    type: 'manual',
    fuelTankLiters: 5.4,
    engineOilMl: 850,
    oilSpec: 'JASO MA / MA2 • SAE 10W-40 (API SG+)',
    gearOilMl: null,
    fuelConsumptionPer100Km: null,
    coolingType: 'liquid',
    hasReplaceableOilFilter: true,
    sourceUrl: 'https://library.ymcapps.net/library/om/app/index.html?baseCode=666N&langId=20',
    manualUrl: 'https://library.ymcapps.net/library/om/contents/pdf/10/B5V-F8199-V0_20.pdf',
    specNotes:
      'Đối chiếu HDSD EXCITER T155 2021–2023 (B5V-F8199-V0): 155,1 cm³ VVA làm mát chất lỏng, bình xăng 5,4 L, thay dầu 850 ml (950 ml khi thay lọc dầu).',
  }),
];

export interface ModelFamilySummary {
  brand: string;
  modelGroup: string;
  type: VehicleType;
  coolingType: CoolingType;
  latestYear: number;
  latestYearLabel: string;
  has2027: boolean;
  generations: VehicleDbSpec[];
}

export function getBrandsSummary(): {
  brand: string;
  modelCount: number;
  generationCount: number;
  latestYear: number;
}[] {
  const map = new Map<
    string,
    { models: Set<string>; generationCount: number; latestYear: number }
  >();

  for (const spec of VEHICLES_DB) {
    const entry = map.get(spec.brand) ?? {
      models: new Set<string>(),
      generationCount: 0,
      latestYear: 0,
    };
    entry.models.add(spec.modelGroup);
    entry.generationCount += 1;
    entry.latestYear = Math.max(entry.latestYear, spec.sortYear);
    map.set(spec.brand, entry);
  }

  return Array.from(map.entries()).map(([brand, data]) => ({
    brand,
    modelCount: data.models.size,
    generationCount: data.generationCount,
    latestYear: data.latestYear,
  }));
}

export function getModelFamiliesByBrand(brand: string): ModelFamilySummary[] {
  const grouped = new Map<string, VehicleDbSpec[]>();
  for (const spec of VEHICLES_DB) {
    if (spec.brand !== brand) continue;
    const list = grouped.get(spec.modelGroup) ?? [];
    list.push(spec);
    grouped.set(spec.modelGroup, list);
  }

  return Array.from(grouped.entries()).map(([modelGroup, list]) => {
    const sorted = [...list].sort((a, b) => b.sortYear - a.sortYear);
    const newest = sorted[0];
    return {
      brand,
      modelGroup,
      type: newest.type,
      coolingType: newest.coolingType,
      latestYear: newest.sortYear,
      latestYearLabel: newest.yearLabel,
      has2027: newest.sortYear >= 2027,
      generations: sorted,
    };
  });
}

export function findVehicleSpecById(dbId?: string | null): VehicleDbSpec | undefined {
  if (!dbId) return undefined;
  return VEHICLES_DB.find((item) => item.id === dbId);
}

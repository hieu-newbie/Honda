import type { FuelLog, MaintenanceLog, Vehicle } from '../types/motodash';
import { findVehicleSpecById } from './vehiclesDb';

function formatIsoDate(year: number, month: number, day: number): string {
  const safeDate = new Date(year, month - 1, day);
  const y = safeDate.getFullYear();
  const m = String(safeDate.getMonth() + 1).padStart(2, '0');
  const d = String(safeDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRelativeMonthDate(
  referenceDate: Date,
  monthsBack: number,
  preferredDay: number
): string {
  const targetMonthStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() - monthsBack,
    1
  );
  const year = targetMonthStart.getFullYear();
  const month = targetMonthStart.getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();

  let day = Math.min(preferredDay, daysInMonth);
  if (monthsBack === 0) {
    day = Math.min(day, referenceDate.getDate());
  }
  day = Math.max(1, day);

  return formatIsoDate(year, month, day);
}

export interface SampleDataset {
  vehicles: Vehicle[];
  activeVehicleId: string;
  fuelLogs: FuelLog[];
  maintenanceLogs: MaintenanceLog[];
}

export function createSampleDataset(referenceDate: Date = new Date()): SampleDataset {
  const vehicleId = 'veh-sample-ab160';
  const todayDay = referenceDate.getDate();

  const curDay1 = Math.max(1, Math.min(8, Math.floor(todayDay * 0.35) || 1));
  const curDayMaint = Math.max(curDay1, Math.min(14, Math.floor(todayDay * 0.6) || 1));
  const curDay2 = Math.max(curDayMaint, Math.min(24, Math.max(1, todayDay - 2)));

  const dFuel1 = getRelativeMonthDate(referenceDate, 2, 10);
  const dFuel2 = getRelativeMonthDate(referenceDate, 2, 25);
  const dFuel3 = getRelativeMonthDate(referenceDate, 1, 9);
  const dFuel4 = getRelativeMonthDate(referenceDate, 1, 24);
  const dFuel5 = getRelativeMonthDate(referenceDate, 0, curDay1);
  const dFuel6 = getRelativeMonthDate(referenceDate, 0, curDay2);

  const dMaint1 = getRelativeMonthDate(referenceDate, 2, 15);
  const dMaint2 = getRelativeMonthDate(referenceDate, 1, 16);
  const dMaint3 = getRelativeMonthDate(referenceDate, 0, curDayMaint);

  const dOldOil = getRelativeMonthDate(referenceDate, 4, 12);
  const dOldGear = getRelativeMonthDate(referenceDate, 8, 5);
  const dOldFilter = getRelativeMonthDate(referenceDate, 9, 20);
  const dOldSpark = getRelativeMonthDate(referenceDate, 7, 14);
  const dOldCoolant = getRelativeMonthDate(referenceDate, 11, 1);

  const ab160Spec = findVehicleSpecById('honda-air-blade-160-2026');

  const sampleVehicle: Vehicle = {
    id: vehicleId,
    dbId: ab160Spec?.id ?? 'honda-air-blade-160-2026',
    name: 'Honda Air Blade 160 (Mẫu)',
    brand: ab160Spec?.brand ?? 'Honda',
    modelGroup: ab160Spec?.modelGroup ?? 'Air Blade',
    model: ab160Spec?.model ?? 'Air Blade 160 (2026)',
    yearLabel: ab160Spec?.yearLabel ?? '2026',
    yearVersion: ab160Spec?.yearVersion ?? 'Đời 2026 • 160cc eSP+ 4 van ABS',
    diffTag: ab160Spec?.diffTag ?? '2026 • 160cc eSP+ 4 van, láp 130 ml',
    badge: ab160Spec?.badge ?? 'Mới nhất',
    plateNumber: '59-X3 868.68',
    type: 'scooter',
    currentOdo: 4250,
    fuelTankLiters: ab160Spec?.fuelTankLiters ?? 4.4,
    engineOilMl: ab160Spec?.engineOilMl ?? 800,
    oilSpec: ab160Spec?.oilSpec ?? 'JASO MB • SAE 10W-30 (API SJ+)',
    gearOilMl: ab160Spec?.gearOilMl ?? 130,
    fuelConsumptionPer100Km: ab160Spec?.fuelConsumptionPer100Km ?? 2.23,
    benchmarkKmPerL: ab160Spec?.benchmarkKmPerL ?? 44.8,
    coolingType: 'liquid',
    sourceUrl: ab160Spec?.sourceUrl ?? 'https://www.honda.com.vn/xe-may/san-pham/air-blade-160125',
    manualUrl:
      ab160Spec?.manualUrl ??
      'https://cdn.honda.com.vn/motorbike-manual/November2025/yGA1ooMcYBDaX4NEkfnH.pdf',
    verifiedDate: ab160Spec?.verifiedDate ?? '2026-12-31',
    specNotes: ab160Spec?.specNotes ?? null,
    createdAt: `${dOldCoolant}T08:00:00.000Z`,
    schedules: [
      {
        id: 'sch-engine-oil',
        name: 'Thay nhớt máy',
        category: 'oil',
        intervalKm: 1500,
        intervalMonths: 3,
        lastDoneOdo: 2600,
        lastDoneDate: dOldOil,
        enabled: true,
        notes: 'Dung tích thay định kỳ 800 ml • JASO MB • SAE 10W-30 (API SJ+)',
      },
      {
        id: 'sch-gear-oil',
        name: 'Thay nhớt láp (dầu truyền động cuối)',
        category: 'oil',
        intervalKm: 4000,
        intervalMonths: 24,
        lastDoneOdo: 900,
        lastDoneDate: dOldGear,
        enabled: true,
        notes: 'Dung tích sau khi xả: 130 ml theo HDSD chính hãng',
      },
      {
        id: 'sch-air-filter',
        name: 'Thay lọc gió động cơ',
        category: 'filter',
        intervalKm: 8000,
        intervalMonths: 12,
        lastDoneOdo: 500,
        lastDoneDate: dOldFilter,
        enabled: true,
        notes: 'Thay sớm hơn nếu thường xuyên đi đường bụi',
      },
      {
        id: 'sch-spark-plug',
        name: 'Kiểm tra / Thay bugi',
        category: 'spark',
        intervalKm: 8000,
        intervalMonths: 12,
        lastDoneOdo: 1000,
        lastDoneDate: dOldSpark,
        enabled: true,
      },
      {
        id: 'sch-brake-tire',
        name: 'Kiểm tra má phanh & áp suất lốp',
        category: 'brake',
        intervalKm: 6000,
        lastDoneOdo: 4090,
        lastDoneDate: dMaint3,
        enabled: true,
      },
      {
        id: 'sch-cvt-service',
        name: 'Vệ sinh bộ nồi, bi nồi & kiểm tra dây curoa',
        category: 'drivetrain',
        intervalKm: 8000,
        lastDoneOdo: 3760,
        lastDoneDate: dMaint2,
        enabled: true,
      },
      {
        id: 'sch-drive-belt',
        name: 'Thay dây curoa (đai truyền động)',
        category: 'drivetrain',
        intervalKm: 24000,
        lastDoneOdo: 0,
        lastDoneDate: dOldCoolant,
        enabled: true,
      },
      {
        id: 'sch-coolant',
        name: 'Thay nước làm mát',
        category: 'cooling',
        intervalKm: 12000,
        intervalMonths: 24,
        lastDoneOdo: 0,
        lastDoneDate: dOldCoolant,
        enabled: true,
      },
    ],
  };

  const fuelLogs: FuelLog[] = [
    {
      id: 'fuel-sample-1',
      vehicleId,
      date: dFuel1,
      odo: 3320,
      liters: 3.8,
      pricePerLiter: 21200,
      totalCost: 80560,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Đổ đầy bình — mốc bắt đầu theo dõi',
      createdAt: `${dFuel1}T08:15:00.000Z`,
    },
    {
      id: 'fuel-sample-2',
      vehicleId,
      date: dFuel2,
      odo: 3505,
      liters: 3.95,
      pricePerLiter: 21400,
      totalCost: 84530,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Cây xăng Petrolimex Ngã Tư Hàng Xanh',
      createdAt: `${dFuel2}T17:40:00.000Z`,
    },
    {
      id: 'fuel-sample-3',
      vehicleId,
      date: dFuel3,
      odo: 3685,
      liters: 3.9,
      pricePerLiter: 21800,
      totalCost: 85020,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Đi nội thành giờ cao điểm nhiều',
      createdAt: `${dFuel3}T07:50:00.000Z`,
    },
    {
      id: 'fuel-sample-4',
      vehicleId,
      date: dFuel4,
      odo: 3880,
      liters: 4.05,
      pricePerLiter: 21500,
      totalCost: 87075,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Chạy đường trường cuối tuần khá tiết kiệm',
      createdAt: `${dFuel4}T18:10:00.000Z`,
    },
    {
      id: 'fuel-sample-5',
      vehicleId,
      date: dFuel5,
      odo: 4055,
      liters: 3.85,
      pricePerLiter: 21100,
      totalCost: 81235,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Đổ đầy bình đầu tháng',
      createdAt: `${dFuel5}T08:30:00.000Z`,
    },
    {
      id: 'fuel-sample-6',
      vehicleId,
      date: dFuel6,
      odo: 4250,
      liters: 4.1,
      pricePerLiter: 21600,
      totalCost: 88560,
      isFullTank: true,
      fuelGrade: 'RON 95-III',
      note: 'Đổ đầy bình sau khi bơm lốp chuẩn áp suất',
      createdAt: `${dFuel6}T17:20:00.000Z`,
    },
  ];

  const maintenanceLogs: MaintenanceLog[] = [
    {
      id: 'maint-sample-1',
      vehicleId,
      date: dMaint1,
      odo: 3390,
      scheduleId: null,
      title: 'Cân chỉnh phanh sau & rửa xe tổng thể',
      cost: 120000,
      location: 'HEAD Honda Quận 3',
      note: 'Kiểm tra lốp và tăng phanh sau',
      createdAt: `${dMaint1}T09:30:00.000Z`,
    },
    {
      id: 'maint-sample-2',
      vehicleId,
      date: dMaint2,
      odo: 3760,
      scheduleId: 'sch-cvt-service',
      title: 'Vệ sinh bộ nồi & kiểm tra dây curoa',
      cost: 250000,
      location: 'Gara xe tay ga Minh Phát',
      note: 'Vệ sinh bố ba càng, chuông nồi sạch rung đầu',
      createdAt: `${dMaint2}T10:15:00.000Z`,
    },
    {
      id: 'maint-sample-3',
      vehicleId,
      date: dMaint3,
      odo: 4090,
      scheduleId: 'sch-brake-tire',
      title: 'Thay má phanh trước & cân áp suất lốp',
      cost: 185000,
      location: 'HEAD Honda Quận 3',
      note: 'Má phanh chính hãng + bơm đúng áp suất khuyến cáo',
      createdAt: `${dMaint3}T15:00:00.000Z`,
    },
  ];

  return {
    vehicles: [sampleVehicle],
    activeVehicleId: vehicleId,
    fuelLogs,
    maintenanceLogs,
  };
}

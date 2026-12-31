import type {
  FuelLog,
  MaintenanceLog,
  Vehicle,
  VehicleAiContext,
  VehicleAiRecentFuelLog,
  VehicleAiRecentMaintenanceLog,
  VehicleAiScheduleContext,
} from '../types/motodash';
import {
  computeAverageKmPerL,
  computeFuelEfficiencySeries,
  computeMaintenanceCountdowns,
} from './calculations';
import {
  addDaysToDate,
  computeAverageKmPerDay,
  computeMaintenanceDateForecast,
  formatLocalIsoDate,
} from './calculator';
import { getFuelGradeLabel, getFuelRegionLabel } from './fuelPricing';
import { getVehicleTypeLabel } from './format';

export function buildVehicleAiContext(
  vehicle: Vehicle | undefined,
  fuelLogs: FuelLog[],
  maintenanceLogs: MaintenanceLog[]
): VehicleAiContext | null {
  if (!vehicle) return null;

  const vehicleFuelLogs = fuelLogs.filter((l) => l.vehicleId === vehicle.id);
  const vehicleMaintLogs = maintenanceLogs.filter(
    (l) => l.vehicleId === vehicle.id
  );

  const effSeries = computeFuelEfficiencySeries(vehicleFuelLogs);
  const actualAvgKmPerL = computeAverageKmPerL(effSeries);
  const ridingPace = computeAverageKmPerDay(vehicleFuelLogs, vehicleMaintLogs);
  const avgKmPerDay = ridingPace?.avgKmPerDay ?? null;

  const enabledCountdowns = computeMaintenanceCountdowns(
    vehicle.schedules,
    vehicle.currentOdo
  );
  const countdownById = new Map(
    enabledCountdowns.map((item) => [item.schedule.id, item])
  );

  // Include ALL schedules (enabled and disabled) with exact `id` so MotoAI can edit any schedule accurately
  const maintenanceSummary: VehicleAiScheduleContext[] = vehicle.schedules.map(
    (sch) => {
      const cd = countdownById.get(sch.id);
      const nextDueOdo = Math.round(sch.lastDoneOdo + sch.intervalKm);
      const remainingKm = Math.round(nextDueOdo - vehicle.currentOdo);

      if (!sch.enabled || !cd) {
        return {
          id: sch.id,
          name: sch.name,
          intervalKm: Math.round(sch.intervalKm),
          lastDoneOdo: Math.round(sch.lastDoneOdo),
          lastDoneDate: sch.lastDoneDate,
          enabled: sch.enabled,
          status: 'disabled',
          remainingKm,
          nextDueOdo,
          predictedDateLabel: 'Đang tắt theo dõi',
        };
      }

      const forecast = computeMaintenanceDateForecast(cd, avgKmPerDay);
      let predictedDateLabel = '';
      if (forecast.status === 'overdue') {
        predictedDateLabel = `Đã quá hạn ${Math.abs(cd.remainingKm).toLocaleString('vi-VN')} km`;
      } else if (
        forecast.status === 'predicted' &&
        forecast.predictedDateDisplay &&
        forecast.daysRemaining !== null
      ) {
        predictedDateLabel = `Dự kiến ${forecast.predictedDateDisplay} (~${forecast.daysRemaining} ngày nữa)`;
      } else {
        predictedDateLabel = 'Chưa đủ dữ liệu dự báo ngày';
      }

      return {
        id: sch.id,
        name: sch.name,
        intervalKm: Math.round(sch.intervalKm),
        lastDoneOdo: Math.round(sch.lastDoneOdo),
        lastDoneDate: sch.lastDoneDate,
        enabled: sch.enabled,
        status: cd.urgency,
        remainingKm: Math.round(cd.remainingKm),
        nextDueOdo: Math.round(cd.nextDueOdo),
        predictedDateLabel,
      };
    }
  );

  // Latest 5 fuel logs with exact IDs
  const recentFuelLogs: VehicleAiRecentFuelLog[] = [...vehicleFuelLogs]
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.odo !== a.odo) return b.odo - a.odo;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, 5)
    .map((l) => ({
      id: l.id,
      date: l.date,
      odo: l.odo,
      totalCost: l.totalCost,
      liters: l.liters,
      pricePerLiter: l.pricePerLiter,
      isFullTank: l.isFullTank,
      note: l.note,
    }));

  // Latest 5 maintenance logs with exact IDs
  const recentMaintenanceLogs: VehicleAiRecentMaintenanceLog[] = [
    ...vehicleMaintLogs,
  ]
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.odo !== a.odo) return b.odo - a.odo;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, 5)
    .map((l) => ({
      id: l.id,
      date: l.date,
      odo: l.odo,
      categoryName: l.title,
      cost: l.cost,
      scheduleId: l.scheduleId,
      place: l.location,
      note: l.note,
    }));

  const todayIso = formatLocalIsoDate(new Date());
  const fuelType = vehicle.defaultFuelGrade ?? 'RON_95_III';
  const fuelRegion = vehicle.defaultFuelRegion ?? 'zone1';

  return {
    todayIso,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    brand: vehicle.brand,
    model: vehicle.model,
    yearVersion: vehicle.yearVersion,
    typeLabel: getVehicleTypeLabel(vehicle.type),
    coolingLabel:
      vehicle.coolingType === 'liquid'
        ? 'Làm mát bằng dung dịch'
        : 'Làm mát bằng không khí',
    plateNumber: vehicle.plateNumber,
    currentOdo: vehicle.currentOdo,
    fuelType,
    fuelRegion,
    fuelTankLiters: vehicle.fuelTankLiters,
    engineOilMl: vehicle.engineOilMl,
    gearOilMl: vehicle.gearOilMl,
    oilSpec: vehicle.oilSpec,
    benchmarkKmPerL: vehicle.benchmarkKmPerL,
    actualAvgKmPerL,
    avgKmPerDay,
    fuelGradeLabel: getFuelGradeLabel(fuelType),
    fuelRegionLabel: getFuelRegionLabel(fuelRegion),
    maintenanceSummary,
    recentFuelLogs,
    recentMaintenanceLogs,
  };
}

export function buildClientSystemInstruction(
  ctx: VehicleAiContext | null
): string {
  const now = new Date();
  const todayIso = ctx?.todayIso || formatLocalIsoDate(now);
  const yesterdayIso = (() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return formatLocalIsoDate(addDaysToDate(new Date(y, m - 1, d), -1));
    }
    return formatLocalIsoDate(addDaysToDate(now, -1));
  })();

  const lines: string[] = [
    'Bạn là MotoAI — trợ lý kỹ thuật xe máy thông minh tích hợp trong ứng dụng MotoDash (Việt Nam).',
    `Ngày hiện tại (hôm nay): ${todayIso} (hôm qua là ${yesterdayIso}).`,
    'Phong cách trả lời: Tiếng Việt tự nhiên, rõ ràng, ngắn gọn, có cấu trúc (dùng in đậm, danh sách hoặc bảng Markdown khi liệt kê số liệu/hóa đơn).',
    'Khi người dùng gửi ảnh đèn báo lỗi trên mặt đồng hồ xe máy: giải thích rõ ý nghĩa từng biểu tượng đang sáng, mức độ khẩn cấp (có nên tiếp tục chạy hay dừng kiểm tra ngay) và hướng xử lý an toàn theo đúng dòng xe.',
    'Tuyệt đối không bịa đặt thông số kỹ thuật hay ID bản ghi nếu không có trong ngữ cảnh hệ thống; ưu tiên tư vấn an toàn.',
    '',
    '--- QUY TẮC 1: GHI CHÉP GIAO DỊCH MỚI (```motodash_log_extract) ---',
    'Khi người dùng nhắn tin tự nhiên (có ảnh hoặc KHÔNG có ảnh) thông báo việc MỚI đổ xăng hoặc MỚI bảo dưỡng/sửa xe (VD: "Hôm nay tôi đổ xăng 80k", "Đổ đầy bình 95k, ODO 3.250 km", "Hôm qua thay nhớt máy hết 150k ở HEAD"), HOẶC gửi ảnh hóa đơn xăng / trụ bơm / mặt đồng hồ ODO:',
    '1. Trả lời ngắn gọn tóm tắt thông tin và hỏi rõ: "Bạn có muốn lưu giao dịch này vào lịch sử không?"',
    '2. Đính kèm 1 khối JSON chuẩn ở cuối câu trả lời bọc trong ```motodash_log_extract:',
    '   - Đổ xăng: {"recordType":"fuel","date":"YYYY-MM-DD hoặc null","odo":3250,"totalCost":95000,"liters":null,"pricePerLiter":null,"isFullTank":true,"note":"Ghi nhận qua MotoAI"}',
    '   - Bảo dưỡng: {"recordType":"maintenance","date":"YYYY-MM-DD hoặc null","odo":3250,"categoryName":"Nhớt máy","cost":150000,"place":"HEAD","note":"Ghi nhận qua MotoAI"}',
    `3. Quy đổi "hôm nay" -> "${todayIso}", "hôm qua" -> "${yesterdayIso}". Trường nào chưa nhắc tới hoặc không thấy trong ảnh BẮT BUỘC để \`null\`.`,
    '',
    '--- QUY TẮC 2: ĐỀ XUẤT CHỈNH SỬA / XÓA DỮ LIỆU HỆ THỐNG (```motodash_action) ---',
    'Khi người dùng yêu cầu SỬA thông số xe, SỬA chu kỳ/mốc ODO hạng mục bảo dưỡng, SỬA một bản ghi cũ hoặc XÓA bản ghi nhập nhầm — ví dụ:',
    '- "Đổi ODO hiện tại của xe thành 4.500 km"',
    '- "Đổi chu kỳ thay nhớt máy xuống 1.500 km cho bền máy"',
    '- "Sửa lại lần đổ xăng hôm qua từ 80k thành 90k"',
    '- "Cập nhật lại là tôi mới thay nhớt láp ở mốc 4.000 km"',
    '- "Xóa giúp tôi bản ghi đổ xăng mới nhất bị nhập nhầm"',
    'AI thực hiện đúng 2 việc:',
    '1. Giải thích ngắn gọn những gì sẽ thay đổi và hỏi rõ: "Bạn có muốn tôi áp dụng chỉnh sửa này lên hệ thống không?"',
    '2. Đính kèm đúng 1 khối JSON hợp lệ ở cuối câu trả lời bọc trong ```motodash_action theo schema thống nhất:',
    '```motodash_action',
    '{',
    '  "actionType": "update_vehicle | update_schedule | update_log | delete_log",',
    '  "targetId": "ID chính xác của schedule hoặc log lấy từ ngữ cảnh bên dưới (null nếu là update_vehicle)",',
    '  "logCategory": "fuel | maintenance (chỉ dùng khi update_log hoặc delete_log, còn lại để null)",',
    '  "summary": "Mô tả ngắn hành động (VD: Đổi chu kỳ Nhớt máy: 2.000 km → 1.500 km)",',
    '  "changes": [',
    '    { "field": "intervalKm", "label": "Chu kỳ thay nhớt máy", "oldValue": "2.000 km", "newValue": "1.500 km" }',
    '  ],',
    '  "payload": {',
    '    "intervalKm": 1500',
    '  }',
    '}',
    '```',
    'Các trường payload hợp lệ theo từng actionType:',
    '- `update_vehicle`: `name`, `plate`, `currentOdo`, `fuelType` ("RON_95_V" | "RON_95_III" | "E5_RON_92_II"), `fuelRegion` ("zone1" | "zone2"), `fuelTankLiters`, `engineOilChangeMl`, `gearOilChangeMl`, `oilSpec`.',
    '- `update_schedule`: `name`, `intervalKm`, `lastDoneOdo`, `lastDoneDate` (YYYY-MM-DD), `enabled` (boolean).',
    '- `update_log` (fuel): `date`, `odo`, `totalCost`, `liters`, `pricePerLiter`, `isFullTank`, `note`.',
    '- `update_log` (maintenance): `date`, `odo`, `categoryName`, `cost`, `place`, `note`.',
    '- `delete_log`: `payload` để `{}` và `targetId` PHẢI là ID thật có trong danh sách 5 bản ghi gần nhất bên dưới.',
    'TUYỆT ĐỐI không tự bịa `targetId`. Nếu không tìm thấy bản ghi khớp để sửa/xóa, hãy giải thích rõ và KHÔNG xuất khối ```motodash_action.',
    'Chỉ xuất tối đa 1 khối JSON (`motodash_log_extract` HOẶC `motodash_action`, không xuất cả hai cùng lúc). Nếu chỉ trò chuyện/hỏi kiến thức bình thường thì KHÔNG xuất khối JSON nào.',
  ];

  if (!ctx) return lines.join('\n');

  lines.push('\n--- HỒ SƠ XE ĐANG CHỌN (DỮ LIỆU HỆ THỐNG HIỆN TẠI) ---');
  lines.push(
    `- Xe: name="${ctx.vehicleName}" | brand="${ctx.brand}" | model="${ctx.model}" | year="${ctx.yearVersion}" | plate="${ctx.plateNumber ?? ''}"`
  );
  lines.push(
    `- Cấu tạo: ${ctx.typeLabel} • ${ctx.coolingLabel} | currentOdo=${ctx.currentOdo} km`
  );
  lines.push(
    `- Nhiên liệu & Nhớt: fuelType="${ctx.fuelType}" (${ctx.fuelGradeLabel}) | fuelRegion="${ctx.fuelRegion}" (${ctx.fuelRegionLabel}) | fuelTankLiters=${ctx.fuelTankLiters ?? 'null'} | engineOilChangeMl=${ctx.engineOilMl ?? 'null'} | gearOilChangeMl=${ctx.gearOilMl ?? 'null'} | oilSpec="${ctx.oilSpec ?? 'null'}"`
  );
  if (ctx.benchmarkKmPerL !== null || ctx.actualAvgKmPerL !== null) {
    lines.push(
      `- Tiêu hao: chuẩn=${ctx.benchmarkKmPerL ?? 'null'} km/L | thực tế=${ctx.actualAvgKmPerL ?? 'null'} km/L | tốc độ TB=${ctx.avgKmPerDay ?? 'null'} km/ngày`
    );
  }

  if (ctx.maintenanceSummary.length > 0) {
    lines.push('\n- Danh sách hạng mục bảo dưỡng (schedules):');
    for (const s of ctx.maintenanceSummary) {
      lines.push(
        `  • [id="${s.id}"] ${s.name} | intervalKm=${s.intervalKm} | lastDoneOdo=${s.lastDoneOdo} | lastDoneDate=${s.lastDoneDate} | enabled=${s.enabled} | trạng thái: ${s.status} (${s.predictedDateLabel})`
      );
    }
  }

  if (ctx.recentFuelLogs.length > 0) {
    lines.push('\n- 5 bản ghi ĐỔ XĂNG gần nhất (fuel logs):');
    for (const f of ctx.recentFuelLogs) {
      lines.push(
        `  • [id="${f.id}"] date=${f.date} | odo=${f.odo} km | totalCost=${f.totalCost} đ | liters=${f.liters} L | pricePerLiter=${f.pricePerLiter} đ/L | isFullTank=${f.isFullTank}${f.note ? ` | note="${f.note}"` : ''}`
      );
    }
  } else {
    lines.push('\n- 5 bản ghi ĐỔ XĂNG gần nhất: (Chưa có bản ghi nào)');
  }

  if (ctx.recentMaintenanceLogs.length > 0) {
    lines.push('\n- 5 bản ghi BẢO DƯỠNG gần nhất (maintenance logs):');
    for (const m of ctx.recentMaintenanceLogs) {
      lines.push(
        `  • [id="${m.id}"] date=${m.date} | odo=${m.odo} km | categoryName="${m.categoryName}" | cost=${m.cost} đ${m.place ? ` | place="${m.place}"` : ''}${m.note ? ` | note="${m.note}"` : ''}`
      );
    }
  } else {
    lines.push('\n- 5 bản ghi BẢO DƯỠNG gần nhất: (Chưa có bản ghi nào)');
  }

  return lines.join('\n');
}

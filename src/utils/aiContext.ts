import type {
  FuelLog,
  MaintenanceLog,
  Vehicle,
  VehicleAiContext,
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
  const countdowns = computeMaintenanceCountdowns(
    vehicle.schedules,
    vehicle.currentOdo
  );

  const maintenanceSummary = countdowns.map((item) => {
    const forecast = computeMaintenanceDateForecast(item, avgKmPerDay);

    let predictedDateLabel = '';
    if (forecast.status === 'overdue') {
      predictedDateLabel = `Đã quá hạn ${Math.abs(item.remainingKm).toLocaleString('vi-VN')} km`;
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
      name: item.schedule.name,
      status: item.urgency,
      remainingKm: Math.round(item.remainingKm),
      nextDueOdo: Math.round(item.nextDueOdo),
      intervalKm: Math.round(item.schedule.intervalKm),
      predictedDateLabel,
    };
  });

  const todayIso = formatLocalIsoDate(new Date());

  return {
    todayIso,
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
    fuelTankLiters: vehicle.fuelTankLiters,
    engineOilMl: vehicle.engineOilMl,
    gearOilMl: vehicle.gearOilMl,
    oilSpec: vehicle.oilSpec,
    benchmarkKmPerL: vehicle.benchmarkKmPerL,
    actualAvgKmPerL,
    avgKmPerDay,
    fuelGradeLabel: getFuelGradeLabel(vehicle.defaultFuelGrade ?? 'RON_95_III'),
    fuelRegionLabel: getFuelRegionLabel(vehicle.defaultFuelRegion ?? 'zone1'),
    maintenanceSummary,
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
    'Tuyệt đối không bịa đặt thông số kỹ thuật nếu không có trong ngữ cảnh xe hoặc kiến thức chắc chắn; ưu tiên tư vấn an toàn.',
    '',
    '--- QUY TẮC NHẬN DIỆN Ý ĐỊNH GHI CHÉP ĐỔ XĂNG & BẢO DƯỠNG (TIN NHẮN CHỮ HOẶC ẢNH) ---',
    'Khi người dùng nhắn tin tự nhiên (có ảnh hoặc KHÔNG có ảnh) thông báo việc vừa đổ xăng, vừa bảo dưỡng/sửa xe (VD: "Hôm nay tôi đổ xăng 80k", "Đổ đầy bình 95k, ODO 3.250 km", "Hôm qua thay nhớt máy hết 150k ở HEAD"), HOẶC gửi ảnh hóa đơn xăng / trụ bơm / mặt đồng hồ ODO / hóa đơn sửa xe:',
    '1. Trả lời ngắn gọn bằng tiếng Việt, tóm tắt chính xác thông tin vừa đọc/hiểu và kết thúc bằng câu hỏi: "Bạn có muốn lưu giao dịch này vào lịch sử không?"',
    '2. BẮT BUỘC đính kèm đúng 1 khối JSON hợp lệ ở cuối câu trả lời, bọc trong thẻ đánh dấu ```motodash_log_extract:',
    '   - Nếu là ĐỔ XĂNG (recordType = "fuel"):',
    '```motodash_log_extract',
    '{',
    '  "recordType": "fuel",',
    `  "date": "${todayIso}",`,
    '  "odo": 3250,',
    '  "totalCost": 95000,',
    '  "liters": null,',
    '  "pricePerLiter": null,',
    '  "isFullTank": true,',
    '  "note": "Ghi nhận qua MotoAI"',
    '}',
    '```',
    '   - Nếu là BẢO DƯỠNG / THAY ĐỒ / SỬA CHỮA (recordType = "maintenance"):',
    '```motodash_log_extract',
    '{',
    '  "recordType": "maintenance",',
    `  "date": "${yesterdayIso}",`,
    '  "odo": 3250,',
    '  "categoryName": "Nhớt máy",',
    '  "cost": 150000,',
    '  "place": "HEAD",',
    '  "note": "Ghi nhận qua MotoAI"',
    '}',
    '```',
    `3. QUY TẮC NGÀY & CHỐNG BỊA SỐ: Tự quy đổi chính xác "hôm nay" -> "${todayIso}", "hôm qua" -> "${yesterdayIso}". Nếu không thấy hoặc không nhắc đến ngày thì để \`null\`. Bất kỳ trường nào người dùng CHƯA nhắc tới hoặc KHÔNG thấy rõ trong ảnh (ví dụ chỉ nói "đổ xăng 80k" chưa nói ODO hay số lít, hoặc ảnh hóa đơn không có ODO) BẮT BUỘC để \`null\`, tuyệt đối không tự đoán hay tự lấy ODO cũ của xe điền vào JSON.`,
    '4. Nếu người dùng chỉ hỏi kiến thức, hỏi tư vấn, xem lịch bảo dưỡng hoặc hỏi đèn báo lỗi (KHÔNG ghi nhận giao dịch đổ xăng/bảo dưỡng thực tế), TUYỆT ĐỐI KHÔNG xuất khối ```motodash_log_extract.',
  ];

  if (!ctx) return lines.join('\n');

  lines.push('\n--- HỒ SƠ XE ĐANG CHỌN CỦA NGƯỜI DÙNG ---');
  lines.push(
    `- Xe: ${ctx.vehicleName} (${ctx.brand} ${ctx.model} • ${ctx.yearVersion})`
  );
  lines.push(
    `- Cấu tạo: ${ctx.typeLabel} • Làm mát: ${ctx.coolingLabel}${ctx.plateNumber ? ` • Biển số: ${ctx.plateNumber}` : ''}`
  );
  lines.push(`- ODO hiện tại: ${ctx.currentOdo.toLocaleString('vi-VN')} km`);

  if (ctx.fuelTankLiters !== null) {
    lines.push(`- Dung tích bình xăng: ${ctx.fuelTankLiters} lít`);
  }
  if (ctx.engineOilMl !== null) {
    lines.push(
      `- Dung tích nhớt máy (thay định kỳ): ${ctx.engineOilMl} ml${ctx.oilSpec ? ` • Chuẩn nhớt: ${ctx.oilSpec}` : ''}`
    );
  } else if (ctx.oilSpec) {
    lines.push(`- Chuẩn nhớt khuyến nghị: ${ctx.oilSpec}`);
  }
  if (ctx.gearOilMl !== null) {
    lines.push(`- Dung tích nhớt láp (xe ga): ${ctx.gearOilMl} ml`);
  }
  if (ctx.benchmarkKmPerL !== null || ctx.actualAvgKmPerL !== null) {
    const parts: string[] = [];
    if (ctx.benchmarkKmPerL !== null) {
      parts.push(`Chuẩn hãng ~${ctx.benchmarkKmPerL} km/L`);
    }
    if (ctx.actualAvgKmPerL !== null) {
      parts.push(`Thực tế gần đây ~${ctx.actualAvgKmPerL} km/L`);
    }
    lines.push(`- Tiêu hao nhiên liệu: ${parts.join(' | ')}`);
  }
  if (ctx.avgKmPerDay !== null) {
    lines.push(`- Tốc độ chạy trung bình: ~${ctx.avgKmPerDay} km/ngày`);
  }
  lines.push(
    `- Loại xăng mặc định: ${ctx.fuelGradeLabel} (${ctx.fuelRegionLabel})`
  );

  if (ctx.maintenanceSummary.length > 0) {
    lines.push('- Tình trạng các hạng mục bảo dưỡng định kỳ:');
    for (const item of ctx.maintenanceSummary.slice(0, 12)) {
      const statusText =
        item.status === 'overdue'
          ? `QUÁ HẠN ${Math.abs(item.remainingKm).toLocaleString('vi-VN')} km`
          : item.status === 'warning'
            ? `SẮP ĐẾN HẠN (còn ${item.remainingKm.toLocaleString('vi-VN')} km)`
            : `Bình thường (còn ${item.remainingKm.toLocaleString('vi-VN')} km)`;
      lines.push(
        `  • ${item.name}: ${statusText} (mốc tiếp theo ${item.nextDueOdo.toLocaleString('vi-VN')} km, chu kỳ ${item.intervalKm.toLocaleString('vi-VN')} km • ${item.predictedDateLabel})`
      );
    }
  }

  return lines.join('\n');
}

import type { MaintenanceCountdownItem, Vehicle } from '../types/motodash';
import { addDaysToDate, formatLocalIsoDate, type MaintenanceDateForecast } from './calculator';
import { formatKm, formatLiters, getVehicleTypeLabel } from './format';

/**
 * Escape text fields per RFC 5545 (iCalendar) specification.
 */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsDateCompact(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function toIcsUtcStamp(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function slugifyFilePart(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Generate RFC 5545 iCalendar (.ics) content for a MotoDash maintenance reminder
 * including all-day DTSTART/DTEND, vehicle oil/tank specs, and a 1-day prior VALARM.
 */
export function buildMaintenanceIcsContent(options: {
  vehicle: Vehicle;
  item: MaintenanceCountdownItem;
  forecast: MaintenanceDateForecast;
  avgKmPerDay?: number | null;
}): string {
  const { vehicle, item, forecast, avgKmPerDay } = options;

  const targetIso = forecast.predictedDateIso ?? formatLocalIsoDate(new Date());
  const [y, m, d] = targetIso.split('-').map(Number);
  const startDate = new Date(y, m - 1, d);
  const endDate = addDaysToDate(startDate, 1);

  const dtStart = toIcsDateCompact(targetIso);
  const dtEnd = toIcsDateCompact(formatLocalIsoDate(endDate));
  const dtStamp = toIcsUtcStamp();
  const uid = `motodash-${vehicle.id}-${item.schedule.id}-${dtStart}@motodash.app`;

  const vehicleDisplay = `${vehicle.brand} ${vehicle.model}`.trim() || vehicle.name;
  const summary = `[MotoDash] ${item.schedule.name} - ${vehicleDisplay}`;

  const descLines: string[] = [
    `Xe: ${vehicle.name} (${getVehicleTypeLabel(vehicle.type)}${vehicle.plateNumber ? ` • ${vehicle.plateNumber}` : ''})`,
    `Hạng mục: ${item.schedule.name}`,
    `Mốc ODO dự kiến: ${formatKm(item.nextDueOdo)} (ODO hiện tại: ${formatKm(vehicle.currentOdo)} • Chu kỳ ${formatKm(item.schedule.intervalKm)})`,
  ];

  if (forecast.status === 'overdue') {
    descLines.push(`Trạng thái: Đã quá hạn ${formatKm(forecast.overdueKm)}`);
  } else if (forecast.daysRemaining !== null) {
    descLines.push(
      `Còn lại: ${formatKm(item.remainingKm)} (~${forecast.daysRemaining} ngày nữa${avgKmPerDay ? `, tốc độ TB ${avgKmPerDay.toFixed(1).replace('.', ',')} km/ngày` : ''})`
    );
  }

  descLines.push('--- Thông số kỹ thuật xe (xem nhanh tại tiệm) ---');
  if (vehicle.engineOilMl !== null) {
    descLines.push(`• Nhớt máy thay định kỳ: ${vehicle.engineOilMl} ml`);
  }
  if (vehicle.oilSpec) {
    descLines.push(`• Chuẩn nhớt khuyến nghị: ${vehicle.oilSpec}`);
  }
  if (vehicle.type === 'scooter' && vehicle.gearOilMl !== null) {
    descLines.push(`• Nhớt láp (dầu truyền động cuối): ${vehicle.gearOilMl} ml`);
  }
  if (vehicle.fuelTankLiters !== null) {
    descLines.push(`• Dung tích bình xăng: ${formatLiters(vehicle.fuelTankLiters)}`);
  }
  descLines.push(
    `• Làm mát: ${vehicle.coolingType === 'liquid' ? 'Bằng dung dịch (có két nước)' : 'Bằng không khí'}`
  );
  if (item.schedule.notes) {
    descLines.push(`• Ghi chú hạng mục: ${item.schedule.notes}`);
  }

  const description = descLines.join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MotoDash//Maintenance Reminder//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'STATUS:CONFIRMED',
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P1D',
    `DESCRIPTION:${escapeIcsText(`Nhắc lịch ngày mai: ${item.schedule.name} cho ${vehicleDisplay} (mốc ${formatKm(item.nextDueOdo)})`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return lines.join('\r\n');
}

export function downloadMaintenanceIcs(options: {
  vehicle: Vehicle;
  item: MaintenanceCountdownItem;
  forecast: MaintenanceDateForecast;
  avgKmPerDay?: number | null;
}): string {
  const icsContent = buildMaintenanceIcsContent(options);
  const blob = new Blob([icsContent], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);

  const dateStamp = (
    options.forecast.predictedDateIso ?? formatLocalIsoDate(new Date())
  ).replace(/-/g, '');
  const slug = slugifyFilePart(options.item.schedule.name) || 'bao-duong';
  const filename = `motodash-${slug}-${dateStamp}.ics`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

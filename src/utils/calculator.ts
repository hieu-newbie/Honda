import type {
  FuelLog,
  MaintenanceCountdownItem,
  MaintenanceLog,
} from '../types/motodash';
import { formatDateVi } from './format';

export interface RidingPaceStats {
  avgKmPerDay: number;
  sampleCount: number;
  spanDays: number;
  windowUsed: '90d' | 'all';
}

export interface MaintenanceDateForecast {
  status: 'overdue' | 'predicted' | 'insufficient_data';
  remainingKm: number;
  overdueKm: number;
  daysRemaining: number | null;
  predictedDateIso: string | null; // YYYY-MM-DD
  predictedDateDisplay: string | null; // DD/MM/YYYY
}

interface OdoDatePoint {
  date: string;
  timeMs: number;
  odo: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const RECENT_WINDOW_DAYS = 90;

/**
 * Parse YYYY-MM-DD into a local midnight timestamp to avoid UTC offset drift.
 */
function parseLocalMidnightMs(isoDate: string): number | null {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return null;
  return date.getTime();
}

export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDate(baseDate: Date, days: number): Date {
  const next = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate()
  );
  next.setDate(next.getDate() + days);
  return next;
}

function computeRateFromPoints(
  points: OdoDatePoint[]
): { avgKmPerDay: number; spanDays: number } | null {
  if (points.length < 2) return null;
  const earliest = points[0];
  const latest = points[points.length - 1];
  const spanDays = Math.round((latest.timeMs - earliest.timeMs) / MS_PER_DAY);
  const deltaOdo = latest.odo - earliest.odo;

  if (!Number.isFinite(spanDays) || spanDays <= 0) return null;
  if (!Number.isFinite(deltaOdo) || deltaOdo <= 0) return null;

  const avgKmPerDay = deltaOdo / spanDays;
  if (!Number.isFinite(avgKmPerDay) || avgKmPerDay <= 0) return null;

  return {
    avgKmPerDay: Number(avgKmPerDay.toFixed(2)),
    spanDays,
  };
}

/**
 * Compute average riding pace (km/day) for the active vehicle by merging ODO records
 * from both fuelLogs and maintenanceLogs sorted chronologically.
 * - Prefers the latest 90-day window when at least 3 valid records exist within 90 days.
 * - Returns null safely (never NaN or Infinity) if data is insufficient.
 */
export function computeAverageKmPerDay(
  fuelLogs: FuelLog[],
  maintenanceLogs: MaintenanceLog[],
  referenceDate: Date = new Date()
): RidingPaceStats | null {
  const combined: OdoDatePoint[] = [];

  for (const log of fuelLogs) {
    if (!Number.isFinite(log.odo) || log.odo <= 0) continue;
    const timeMs = parseLocalMidnightMs(log.date);
    if (timeMs === null) continue;
    combined.push({ date: log.date, timeMs, odo: log.odo });
  }

  for (const log of maintenanceLogs) {
    if (!Number.isFinite(log.odo) || log.odo <= 0) continue;
    const timeMs = parseLocalMidnightMs(log.date);
    if (timeMs === null) continue;
    combined.push({ date: log.date, timeMs, odo: log.odo });
  }

  if (combined.length < 2) return null;

  combined.sort((a, b) => {
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    return a.odo - b.odo;
  });

  // Deduplicate identical calendar days by keeping the highest ODO recorded on that day
  const byDay = new Map<string, OdoDatePoint>();
  for (const pt of combined) {
    const existing = byDay.get(pt.date);
    if (!existing || pt.odo > existing.odo) {
      byDay.set(pt.date, pt);
    }
  }
  const uniquePoints = Array.from(byDay.values()).sort(
    (a, b) => a.timeMs - b.timeMs
  );

  if (uniquePoints.length < 2) return null;

  const refMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();
  const latestMs = Math.max(
    refMidnight,
    uniquePoints[uniquePoints.length - 1].timeMs
  );
  const cutoff90dMs = latestMs - RECENT_WINDOW_DAYS * MS_PER_DAY;
  const recent90d = uniquePoints.filter((p) => p.timeMs >= cutoff90dMs);

  if (recent90d.length >= 3) {
    const recentRate = computeRateFromPoints(recent90d);
    if (recentRate) {
      return {
        avgKmPerDay: recentRate.avgKmPerDay,
        sampleCount: recent90d.length,
        spanDays: recentRate.spanDays,
        windowUsed: '90d',
      };
    }
  }

  const allRate = computeRateFromPoints(uniquePoints);
  if (!allRate) return null;

  return {
    avgKmPerDay: allRate.avgKmPerDay,
    sampleCount: uniquePoints.length,
    spanDays: allRate.spanDays,
    windowUsed: 'all',
  };
}

/**
 * Predict the maintenance due date for an enabled maintenance item based on avgKmPerDay.
 */
export function computeMaintenanceDateForecast(
  item: MaintenanceCountdownItem,
  avgKmPerDay: number | null,
  today: Date = new Date()
): MaintenanceDateForecast {
  const remainingKm = item.remainingKm;

  if (remainingKm <= 0) {
    return {
      status: 'overdue',
      remainingKm,
      overdueKm: Math.abs(Math.round(remainingKm)),
      daysRemaining: 0,
      predictedDateIso: formatLocalIsoDate(today),
      predictedDateDisplay: formatDateVi(formatLocalIsoDate(today)),
    };
  }

  if (
    avgKmPerDay === null ||
    !Number.isFinite(avgKmPerDay) ||
    avgKmPerDay <= 0
  ) {
    return {
      status: 'insufficient_data',
      remainingKm,
      overdueKm: 0,
      daysRemaining: null,
      predictedDateIso: null,
      predictedDateDisplay: null,
    };
  }

  const daysRemaining = Math.max(1, Math.ceil(remainingKm / avgKmPerDay));
  if (!Number.isFinite(daysRemaining)) {
    return {
      status: 'insufficient_data',
      remainingKm,
      overdueKm: 0,
      daysRemaining: null,
      predictedDateIso: null,
      predictedDateDisplay: null,
    };
  }

  const predictedDate = addDaysToDate(today, daysRemaining);
  const predictedDateIso = formatLocalIsoDate(predictedDate);

  return {
    status: 'predicted',
    remainingKm,
    overdueKm: 0,
    daysRemaining,
    predictedDateIso,
    predictedDateDisplay: formatDateVi(predictedDateIso),
  };
}

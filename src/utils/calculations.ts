import type {
  FuelEfficiencyPoint,
  FuelLog,
  FuelSummaryStats,
  FuelTimeRange,
  MaintenanceCountdownItem,
  MaintenanceLog,
  MaintenanceSchedule,
  MonthlyExpensePoint,
} from '../types/motodash';
import { formatShortDateVi } from './format';

/**
 * Parse YYYY-MM-DD safely in local calendar terms without timezone shifting.
 */
export function parseYearMonth(isoDate: string): { year: number; month: number } {
  const [y, m] = isoDate.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    month: Number.isFinite(m) ? m : new Date().getMonth() + 1,
  };
}

export function toMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Sort fuel logs ascending by ODO (then date, then createdAt) for accurate interval math.
 */
export function sortFuelLogsAscending(logs: FuelLog[]): FuelLog[] {
  return [...logs].sort((a, b) => {
    if (a.odo !== b.odo) return a.odo - b.odo;
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Exact fuel consumption formula:
 * Only calculated between consecutive `isFullTank = true` logs:
 * (current ODO - previous full-tank ODO) / sum(liters after previous full tank up to current full tank)
 */
export function computeFuelEfficiencySeries(logs: FuelLog[]): FuelEfficiencyPoint[] {
  const sorted = sortFuelLogsAscending(logs);
  const points: FuelEfficiencyPoint[] = [];

  let lastFullIndex = -1;

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    if (!current.isFullTank) continue;

    if (lastFullIndex !== -1) {
      const prevFull = sorted[lastFullIndex];
      const distanceKm = current.odo - prevFull.odo;

      let litersUsed = 0;
      for (let j = lastFullIndex + 1; j <= i; j++) {
        litersUsed += sorted[j].liters;
      }

      if (distanceKm > 0 && litersUsed > 0) {
        const kmPerL = distanceKm / litersUsed;
        points.push({
          id: current.id,
          date: current.date,
          label: formatShortDateVi(current.date),
          odo: current.odo,
          prevOdo: prevFull.odo,
          distanceKm,
          litersUsed: Number(litersUsed.toFixed(2)),
          kmPerL: Number(kmPerL.toFixed(1)),
        });
      }
    }

    lastFullIndex = i;
  }

  return points;
}

/**
 * Weighted average km/L across all valid full-tank intervals.
 */
export function computeAverageKmPerL(points: FuelEfficiencyPoint[]): number | null {
  if (points.length === 0) return null;
  const totalDistance = points.reduce((acc, p) => acc + p.distanceKm, 0);
  const totalLiters = points.reduce((acc, p) => acc + p.litersUsed, 0);
  if (totalDistance <= 0 || totalLiters <= 0) return null;
  return Number((totalDistance / totalLiters).toFixed(1));
}

/**
 * Compute fuel KPI summary strictly isolated from maintenance expenses.
 */
export function computeFuelSummary(
  fuelLogs: FuelLog[],
  range: FuelTimeRange,
  referenceDate: Date = new Date()
): FuelSummaryStats {
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const prevDate = new Date(refYear, refMonth - 2, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonth = prevDate.getMonth() + 1;

  const currentMonthLogs = fuelLogs.filter((log) => {
    const { year, month } = parseYearMonth(log.date);
    return year === refYear && month === refMonth;
  });

  const prevMonthLogs = fuelLogs.filter((log) => {
    const { year, month } = parseYearMonth(log.date);
    return year === prevYear && month === prevMonth;
  });

  const filteredLogs = fuelLogs.filter((log) => {
    if (range === 'all') return true;
    const { year, month } = parseYearMonth(log.date);
    if (range === 'year') return year === refYear;
    return year === refYear && month === refMonth;
  });

  const totalCost = filteredLogs.reduce((sum, l) => sum + l.totalCost, 0);
  const totalLiters = filteredLogs.reduce((sum, l) => sum + l.liters, 0);
  const fillCount = filteredLogs.length;
  const avgCostPerFill = fillCount > 0 ? totalCost / fillCount : 0;
  const avgPricePerLiter = totalLiters > 0 ? totalCost / totalLiters : 0;

  const currentMonthFillCount = currentMonthLogs.length;
  const currentMonthFuelCost = currentMonthLogs.reduce((sum, l) => sum + l.totalCost, 0);
  const prevMonthFuelCost = prevMonthLogs.reduce((sum, l) => sum + l.totalCost, 0);

  const hasCurrentMonthData =
    currentMonthFillCount > 0 && currentMonthFuelCost > 0;
  const monthOverMonthPct =
    hasCurrentMonthData && prevMonthFuelCost > 0
      ? ((currentMonthFuelCost - prevMonthFuelCost) / prevMonthFuelCost) * 100
      : null;

  return {
    totalCost,
    totalLiters: Number(totalLiters.toFixed(2)),
    fillCount,
    avgCostPerFill,
    avgPricePerLiter,
    monthOverMonthPct,
    prevMonthFuelCost,
    currentMonthFuelCost,
    currentMonthFillCount,
  };
}

/**
 * Compute total vehicle cost for current month (Fuel + Maintenance).
 */
export function computeCurrentMonthExpenses(
  fuelLogs: FuelLog[],
  maintenanceLogs: MaintenanceLog[],
  referenceDate: Date = new Date()
): { fuel: number; maintenance: number; total: number } {
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;

  const fuel = fuelLogs
    .filter((l) => {
      const { year, month } = parseYearMonth(l.date);
      return year === refYear && month === refMonth;
    })
    .reduce((sum, l) => sum + l.totalCost, 0);

  const maintenance = maintenanceLogs
    .filter((l) => {
      const { year, month } = parseYearMonth(l.date);
      return year === refYear && month === refMonth;
    })
    .reduce((sum, l) => sum + l.cost, 0);

  return {
    fuel,
    maintenance,
    total: fuel + maintenance,
  };
}

/**
 * Build last 6 calendar months stacked bar chart data (Fuel vs Maintenance).
 */
export function computeLast6MonthsExpenses(
  fuelLogs: FuelLog[],
  maintenanceLogs: MaintenanceLog[],
  referenceDate: Date = new Date()
): MonthlyExpensePoint[] {
  const buckets: MonthlyExpensePoint[] = [];
  const map = new Map<string, MonthlyExpensePoint>();

  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const key = toMonthKey(year, month);
    const point: MonthlyExpensePoint = {
      monthKey: key,
      label: `Th${month}`,
      fullLabel: `Tháng ${month}/${year}`,
      fuelCost: 0,
      maintenanceCost: 0,
      totalCost: 0,
    };
    buckets.push(point);
    map.set(key, point);
  }

  for (const log of fuelLogs) {
    const { year, month } = parseYearMonth(log.date);
    const bucket = map.get(toMonthKey(year, month));
    if (bucket) {
      bucket.fuelCost += log.totalCost;
      bucket.totalCost += log.totalCost;
    }
  }

  for (const log of maintenanceLogs) {
    const { year, month } = parseYearMonth(log.date);
    const bucket = map.get(toMonthKey(year, month));
    if (bucket) {
      bucket.maintenanceCost += log.cost;
      bucket.totalCost += log.cost;
    }
  }

  return buckets;
}

/**
 * Operating cost per km (VNĐ/km) across tracked ODO distance.
 * Excludes the initial baseline fuel log's cost (which covers distance before tracking started)
 * when calculating cost over the tracked interval [minOdo, maxOdo].
 */
export function computeOperatingCostPerKm(
  fuelLogs: FuelLog[],
  maintenanceLogs: MaintenanceLog[],
  currentOdo: number
): number | null {
  const allOdos: number[] = [
    ...fuelLogs.map((l) => l.odo),
    ...maintenanceLogs.map((l) => l.odo),
  ].filter((odo) => odo > 0);

  if (allOdos.length === 0) return null;

  const minOdo = Math.min(...allOdos);
  const maxOdo = Math.max(currentOdo, ...allOdos);
  const trackedDistance = maxOdo - minOdo;

  if (trackedDistance <= 0) return null;

  const sortedFuel = sortFuelLogsAscending(fuelLogs);
  // First fuel fill establishes baseline ODO; subsequent fills fuel the tracked distance.
  const trackedFuelCost =
    sortedFuel.length > 1
      ? sortedFuel.slice(1).reduce((sum, l) => sum + l.totalCost, 0)
      : sortedFuel.reduce((sum, l) => sum + l.totalCost, 0);

  const trackedMaintenanceCost = maintenanceLogs.reduce((sum, l) => sum + l.cost, 0);

  return Math.round((trackedFuelCost + trackedMaintenanceCost) / trackedDistance);
}

/**
 * Compute maintenance countdown states for enabled schedules.
 * - Red (overdue): remainingKm <= 0 ("Quá hạn X km")
 * - Amber (warning): 0 < remainingRatio <= 0.25
 * - Green (ok): remainingRatio > 0.25
 */
export function computeMaintenanceCountdowns(
  schedules: MaintenanceSchedule[],
  currentOdo: number
): MaintenanceCountdownItem[] {
  return schedules
    .filter((s) => s.enabled && s.intervalKm > 0)
    .map((schedule) => {
      const usedKm = Math.max(0, currentOdo - schedule.lastDoneOdo);
      const remainingKm = schedule.intervalKm - usedKm;
      const remainingRatio = remainingKm / schedule.intervalKm;
      const progressPercent = Math.min(100, Math.max(0, (usedKm / schedule.intervalKm) * 100));

      let urgency: MaintenanceCountdownItem['urgency'] = 'ok';
      if (remainingKm <= 0) {
        urgency = 'overdue';
      } else if (remainingRatio <= 0.25) {
        urgency = 'warning';
      }

      return {
        schedule,
        usedKm,
        remainingKm,
        remainingRatio,
        progressPercent,
        urgency,
        nextDueOdo: schedule.lastDoneOdo + schedule.intervalKm,
      };
    })
    .sort((a, b) => a.remainingRatio - b.remainingRatio);
}

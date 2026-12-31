import { useMemo } from 'react';
import { Bike, Plus, Sparkles } from 'lucide-react';
import { useMotoStore } from '../../store/useMotoStore';
import {
  computeAverageKmPerL,
  computeCurrentMonthExpenses,
  computeFuelEfficiencySeries,
  computeFuelSummary,
  computeLast6MonthsExpenses,
  computeMaintenanceCountdowns,
  computeOperatingCostPerKm,
} from '../../utils/calculations';
import { computeAverageKmPerDay } from '../../utils/calculator';
import { SampleDataBanner } from './SampleDataBanner';
import { FuelHeroCard } from './FuelHeroCard';
import { CompanionKpiGrid } from './CompanionKpiGrid';
import { FuelEfficiencyChart } from './FuelEfficiencyChart';
import { MonthlyExpenseChart } from './MonthlyExpenseChart';
import type { QuickFuelPrefill } from '../../types/motodash';
import { MaintenanceCountdownCard } from './MaintenanceCountdownCard';
import { VehicleSpecsCard } from '../vehicle/VehicleSpecsCard';
import { FuelPriceTickerCard } from '../fuel/FuelPriceTickerCard';
import { FuelEstimatorCard } from '../fuel/FuelEstimatorCard';

interface DashboardViewProps {
  onOpenVehiclePicker: () => void;
  onOpenFuelEntryWithPrefill: (prefill: QuickFuelPrefill) => void;
  onNotify?: (msg: string) => void;
}

export function DashboardView({
  onOpenVehiclePicker,
  onOpenFuelEntryWithPrefill,
  onNotify,
}: DashboardViewProps) {
  const theme = useMotoStore((s) => s.theme);
  const fuelTimeRange = useMotoStore((s) => s.fuelTimeRange);
  const setFuelTimeRange = useMotoStore((s) => s.setFuelTimeRange);
  const setActiveTab = useMotoStore((s) => s.setActiveTab);
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const allFuelLogs = useMotoStore((s) => s.fuelLogs);
  const allMaintenanceLogs = useMotoStore((s) => s.maintenanceLogs);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  const vehicleFuelLogs = useMemo(
    () => allFuelLogs.filter((l) => l.vehicleId === activeVehicle?.id),
    [allFuelLogs, activeVehicle?.id]
  );

  const vehicleMaintenanceLogs = useMemo(
    () => allMaintenanceLogs.filter((l) => l.vehicleId === activeVehicle?.id),
    [allMaintenanceLogs, activeVehicle?.id]
  );

  const fuelSummary = useMemo(
    () => computeFuelSummary(vehicleFuelLogs, fuelTimeRange),
    [vehicleFuelLogs, fuelTimeRange]
  );

  const efficiencySeries = useMemo(
    () => computeFuelEfficiencySeries(vehicleFuelLogs),
    [vehicleFuelLogs]
  );

  const avgKmPerL = useMemo(
    () => computeAverageKmPerL(efficiencySeries),
    [efficiencySeries]
  );

  const latestKmPerL =
    efficiencySeries.length > 0
      ? efficiencySeries[efficiencySeries.length - 1].kmPerL
      : null;

  const monthExpenses = useMemo(
    () => computeCurrentMonthExpenses(vehicleFuelLogs, vehicleMaintenanceLogs),
    [vehicleFuelLogs, vehicleMaintenanceLogs]
  );

  const last6Months = useMemo(
    () => computeLast6MonthsExpenses(vehicleFuelLogs, vehicleMaintenanceLogs),
    [vehicleFuelLogs, vehicleMaintenanceLogs]
  );

  const operatingCostPerKm = useMemo(
    () =>
      computeOperatingCostPerKm(
        vehicleFuelLogs,
        vehicleMaintenanceLogs,
        activeVehicle?.currentOdo ?? 0
      ),
    [vehicleFuelLogs, vehicleMaintenanceLogs, activeVehicle?.currentOdo]
  );

  const countdowns = useMemo(
    () =>
      computeMaintenanceCountdowns(
        activeVehicle?.schedules ?? [],
        activeVehicle?.currentOdo ?? 0
      ),
    [activeVehicle?.schedules, activeVehicle?.currentOdo]
  );

  const ridingPace = useMemo(
    () => computeAverageKmPerDay(vehicleFuelLogs, vehicleMaintenanceLogs),
    [vehicleFuelLogs, vehicleMaintenanceLogs]
  );

  const overdueCount = countdowns.filter((c) => c.urgency === 'overdue').length;
  const warningCount = countdowns.filter((c) => c.urgency === 'warning').length;
  const isDark = theme === 'dark';
  const isEmptyVehicle =
    vehicleFuelLogs.length === 0 && vehicleMaintenanceLogs.length === 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      <SampleDataBanner />

      {isEmptyVehicle && activeVehicle && (
        <section className="rounded-3xl border border-teal-500/30 bg-teal-500/8 p-4 sm:p-5 dark:border-teal-400/25 dark:bg-teal-500/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-300">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  Sổ xe “{activeVehicle.name}” đã sẵn sàng!
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Chọn đúng dòng xe &amp; đời xe chính hãng hoặc ghi nhận lần đổ xăng đầu tiên để bắt đầu theo dõi tiêu hao và chi phí.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenVehiclePicker}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-teal-500/50 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-100 cursor-pointer"
              >
                <Bike className="h-4 w-4 text-sky-500" />
                <span>Chọn dòng xe</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFuelEntryWithPrefill({ isFullTank: true })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-500 px-3.5 text-xs font-bold text-slate-950 cursor-pointer"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Ghi đổ xăng đầu tiên</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {activeVehicle && <FuelPriceTickerCard vehicle={activeVehicle} />}

      <FuelHeroCard
        stats={fuelSummary}
        range={fuelTimeRange}
        onRangeChange={setFuelTimeRange}
      />

      <CompanionKpiGrid
        avgKmPerL={avgKmPerL}
        latestKmPerL={latestKmPerL}
        monthFuelCost={monthExpenses.fuel}
        monthMaintenanceCost={monthExpenses.maintenance}
        monthTotalCost={monthExpenses.total}
        operatingCostPerKm={operatingCostPerKm}
        overdueCount={overdueCount}
        warningCount={warningCount}
        onJumpToMaintenance={() => setActiveTab('maintenance')}
      />

      {activeVehicle && (
        <FuelEstimatorCard
          vehicle={activeVehicle}
          actualAvgKmPerL={avgKmPerL}
          onLogEstimatedFuel={onOpenFuelEntryWithPrefill}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
        <FuelEfficiencyChart
          data={efficiencySeries}
          benchmarkKmPerL={activeVehicle?.benchmarkKmPerL ?? null}
          vehicleType={activeVehicle?.type}
          isDark={isDark}
        />
        <MonthlyExpenseChart data={last6Months} isDark={isDark} />
      </div>

      <MaintenanceCountdownCard
        items={countdowns}
        vehicle={activeVehicle}
        avgKmPerDay={ridingPace?.avgKmPerDay ?? null}
        onViewAll={() => setActiveTab('maintenance')}
        onNotify={onNotify}
      />

      {activeVehicle && (
        <VehicleSpecsCard
          vehicle={activeVehicle}
          onChangeVehicle={onOpenVehiclePicker}
          compact
        />
      )}
    </div>
  );
}

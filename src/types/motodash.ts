export type VehicleType = 'scooter' | 'underbone' | 'manual';
export type CoolingType = 'liquid' | 'air';
export type ThemeMode = 'dark' | 'light';
export type ActiveTab =
  | 'dashboard'
  | 'history'
  | 'maintenance'
  | 'ai'
  | 'settings';
export type FuelTimeRange = 'month' | 'year' | 'all';
export type FuelGradeKey = 'RON_95_V' | 'RON_95_III' | 'E5_RON_92_II';
export type FuelRegion = 'zone1' | 'zone2';
export type FuelPriceSyncStatus =
  | 'idle'
  | 'loading'
  | 'live'
  | 'cached'
  | 'offline_fallback';

export interface FuelPriceItem {
  key: FuelGradeKey;
  label: string;
  officialTitle: string;
  zone1: number;
  zone2: number;
}

export interface FuelPriceTable {
  items: Record<FuelGradeKey, FuelPriceItem>;
  effectiveDate: string;
  effectiveIso: string;
  fetchedAt: string;
  sourceName: string;
  sourceUrl: string;
  sourceTier?: 'petrolimex_direct' | 'gemini_search_grounding';
}

export interface QuickFuelPrefill {
  liters?: number;
  totalCost?: number;
  isFullTank?: boolean;
  note?: string;
}

export type MaintenanceCategory =
  | 'oil'
  | 'drivetrain'
  | 'filter'
  | 'cooling'
  | 'spark'
  | 'brake'
  | 'tire'
  | 'other';

export interface MaintenanceSchedule {
  id: string;
  name: string;
  category: MaintenanceCategory;
  intervalKm: number;
  intervalMonths?: number;
  lastDoneOdo: number;
  lastDoneDate: string; // YYYY-MM-DD
  enabled: boolean;
  notes?: string;
}

export interface DefaultScheduleTemplate {
  id: string;
  name: string;
  category: MaintenanceCategory;
  intervalKm: number;
  intervalMonths?: number;
  notes?: string;
}

export interface VehicleDbSpec {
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
  benchmarkKmPerL: number | null;
  coolingType: CoolingType;
  hasReplaceableOilFilter?: boolean;
  defaultSchedules: DefaultScheduleTemplate[];
  sourceUrl: string;
  manualUrl?: string | null;
  verifiedDate: string; // YYYY-MM-DD
  specNotes?: string;
}

export interface Vehicle {
  id: string;
  dbId?: string | null;
  name: string;
  brand: string;
  modelGroup?: string;
  model: string;
  yearLabel?: string;
  yearVersion: string;
  diffTag?: string | null;
  badge?: string | null;
  plateNumber?: string;
  defaultFuelGrade?: FuelGradeKey;
  defaultFuelRegion?: FuelRegion;
  type: VehicleType;
  currentOdo: number;
  fuelTankLiters: number | null;
  engineOilMl: number | null;
  oilSpec: string | null;
  gearOilMl: number | null;
  fuelConsumptionPer100Km?: number | null;
  benchmarkKmPerL: number | null;
  coolingType: CoolingType;
  sourceUrl?: string | null;
  manualUrl?: string | null;
  verifiedDate?: string | null;
  specNotes?: string | null;
  schedules: MaintenanceSchedule[];
  createdAt: string;
}

export interface CustomVehicleInput {
  name: string;
  brand: string;
  model: string;
  yearVersion: string;
  plateNumber?: string;
  defaultFuelGrade?: FuelGradeKey;
  defaultFuelRegion?: FuelRegion;
  type: VehicleType;
  currentOdo: number;
  fuelTankLiters: number | null;
  engineOilMl: number | null;
  oilSpec: string | null;
  gearOilMl: number | null;
  fuelConsumptionPer100Km: number | null;
  benchmarkKmPerL: number | null;
  coolingType: CoolingType;
}

export interface FuelLog {
  id: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  odo: number;
  liters: number;
  pricePerLiter: number;
  totalCost: number;
  isFullTank: boolean;
  fuelGrade?: string;
  note?: string;
  imageId?: string;
  createdAt: string;
}

export interface MaintenanceLog {
  id: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  odo: number;
  scheduleId?: string | null;
  title: string;
  cost: number;
  location?: string;
  note?: string;
  imageId?: string;
  createdAt: string;
}

export type MaintenanceUrgency = 'overdue' | 'warning' | 'ok';

export interface MaintenanceCountdownItem {
  schedule: MaintenanceSchedule;
  usedKm: number;
  remainingKm: number;
  remainingRatio: number;
  progressPercent: number;
  urgency: MaintenanceUrgency;
  nextDueOdo: number;
}

export interface FuelEfficiencyPoint {
  id: string;
  date: string;
  label: string;
  odo: number;
  prevOdo: number;
  distanceKm: number;
  litersUsed: number;
  kmPerL: number;
}

export interface MonthlyExpensePoint {
  monthKey: string; // YYYY-MM
  label: string; // Th10, Th11...
  fullLabel: string; // Tháng 10/2026
  fuelCost: number;
  maintenanceCost: number;
  totalCost: number;
}

export interface FuelSummaryStats {
  totalCost: number;
  totalLiters: number;
  fillCount: number;
  avgCostPerFill: number;
  avgPricePerLiter: number;
  monthOverMonthPct: number | null;
  prevMonthFuelCost: number;
  currentMonthFuelCost: number;
  currentMonthFillCount: number;
}

export interface ExtractedFuelDraft {
  recordType: 'fuel';
  date: string | null; // YYYY-MM-DD or null
  odo: number | null;
  totalCost: number | null;
  liters: number | null;
  pricePerLiter: number | null;
  isFullTank: boolean;
  note: string | null;
}

export interface ExtractedMaintenanceDraft {
  recordType: 'maintenance';
  date: string | null; // YYYY-MM-DD or null
  odo: number | null;
  categoryName: string | null;
  cost: number | null;
  place: string | null;
  note: string | null;
}

export type ExtractedLogDraft = ExtractedFuelDraft | ExtractedMaintenanceDraft;

export type MotoAiActionType =
  | 'update_vehicle'
  | 'update_schedule'
  | 'update_log'
  | 'delete_log';

export interface MotoAiActionDiffItem {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface MotoAiActionProposal {
  actionType: MotoAiActionType;
  targetId: string | null;
  logCategory: 'fuel' | 'maintenance' | null;
  summary: string;
  changes: MotoAiActionDiffItem[];
  payload: Record<string, unknown>;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageThumbnail?: string;
  hadImage?: boolean;
  imageMeta?: string;
  modelUsed?: string;
  logExtract?: ExtractedLogDraft | null;
  /** Legacy alias kept optional for smooth reading of previously stored localStorage messages */
  fuelExtract?: Omit<ExtractedFuelDraft, 'recordType'> | null;
  actionProposal?: MotoAiActionProposal | null;
  logActionStatus?: 'saved' | 'dismissed' | null;
  fuelSavedLogId?: string | null;
  sourceUserMsgId?: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiChatMessage[];
}

export interface VehicleChatSessionsState {
  activeSessionId: string | null;
  sessions: ChatSession[];
}

export interface VehicleAiScheduleContext {
  id: string;
  name: string;
  intervalKm: number;
  lastDoneOdo: number;
  lastDoneDate: string;
  enabled: boolean;
  status: 'overdue' | 'warning' | 'ok' | 'disabled';
  remainingKm: number;
  nextDueOdo: number;
  predictedDateLabel: string;
}

export interface VehicleAiRecentFuelLog {
  id: string;
  date: string;
  odo: number;
  totalCost: number;
  liters: number;
  pricePerLiter: number;
  isFullTank: boolean;
  note?: string;
}

export interface VehicleAiRecentMaintenanceLog {
  id: string;
  date: string;
  odo: number;
  categoryName: string;
  cost: number;
  scheduleId?: string | null;
  place?: string;
  note?: string;
}

export interface VehicleAiContext {
  todayIso: string;
  vehicleId: string;
  vehicleName: string;
  brand: string;
  model: string;
  yearVersion: string;
  typeLabel: string;
  coolingLabel: string;
  plateNumber?: string;
  currentOdo: number;
  fuelType: FuelGradeKey;
  fuelRegion: FuelRegion;
  fuelTankLiters: number | null;
  engineOilMl: number | null;
  gearOilMl: number | null;
  oilSpec: string | null;
  benchmarkKmPerL: number | null;
  actualAvgKmPerL: number | null;
  avgKmPerDay: number | null;
  fuelGradeLabel: string;
  fuelRegionLabel: string;
  maintenanceSummary: VehicleAiScheduleContext[];
  recentFuelLogs: VehicleAiRecentFuelLog[];
  recentMaintenanceLogs: VehicleAiRecentMaintenanceLog[];
}

export type DashboardPeriod = "today" | "7d" | "30d" | "month" | "year";

export type DashboardMovementType = "sale" | "mortality" | "transfer";

export type DashboardSubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "suspended"
  | "canceled"
  | null;

export interface DashboardLowSurvivalTank {
  id: string;
  tankNumber: number;
  currentQuantity: number;
  initialQuantity: number;
  totalMortality: number;
  survivalRate: number;
  daysInCulture: number;
}

export interface DashboardDailyPoint {
  date: string;
  sales: number;
  mortality: number;
  transfers: number;
  stocked?: number;
}

export interface DashboardMovementsComparison {
  previousSalesQuantity: number;
  previousMortalityQuantity: number;
  previousTransfersQuantity: number;
  previousStockedQuantity: number;
  salesDeltaPct: number | null;
  mortalityDeltaPct: number | null;
  transfersDeltaPct: number | null;
  stockedDeltaPct: number | null;
}

export interface DashboardAerationAlertPoint {
  date: string;
  alertsCount: number;
  minPsi: number | null;
  avgPsi: number | null;
}

export interface DashboardRecentMovement {
  id: string;
  movementType: DashboardMovementType;
  quantity: number;
  movementDate: string;
  notes: string | null;
  sourceTankNumber: number | null;
  destinationTankNumber: number | null;
}

export interface DashboardBlowerReading {
  psi: number;
  isAlert: boolean;
  createdAt: string;
}

export interface DashboardBlower {
  id: string;
  blowerId: string;
  name: string | null;
  isOnline: boolean;
  currentThreshold: number;
  lastAlertState: boolean;
  wifiRssi: number | null;
  firmwareVersion: string | null;
  lastReading: DashboardBlowerReading | null;
}

export interface DashboardSubscription {
  planCode: string | null;
  planName: string | null;
  status: DashboardSubscriptionStatus;
  daysRemaining: number;
  inGracePeriod: boolean;
}

export interface DashboardSummary {
  generatedAt: string;
  farmName?: string;
  tanks: {
    total: number;
    active: number;
    empty: number;
    maintenance: number;
    occupancyRate: number;
    lowSurvivalCount: number;
    lowSurvivalTanks: DashboardLowSurvivalTank[];
  };
  population: {
    activeBatchesCount: number;
    totalCurrentQuantity: number;
    totalInitialQuantity: number;
    survivalRate: number | null;
  };
  movements: {
    period: DashboardPeriod;
    from: string;
    salesQuantity: number;
    mortalityQuantity: number;
    transfersQuantity: number;
    stockedQuantity: number;
    stockedBatchesCount: number;
    harvestedBatchesCount: number;
    comparison?: DashboardMovementsComparison;
    dailySeries: DashboardDailyPoint[];
    recent: DashboardRecentMovement[];
  };
  aerations: {
    totalBlowers: number;
    onlineCount: number;
    offlineCount: number;
    activeAlertsCount: number;
    alertsLast24h: number;
    alertsInPeriod?: number;
    alertsSeries?: DashboardAerationAlertPoint[];
    blowers: DashboardBlower[];
  };
  subscription: DashboardSubscription;
}

export interface GetDashboardSummaryResponse {
  data: DashboardSummary;
}

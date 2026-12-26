export enum BatchStatus {
    ACTIVE = 'isActive',
    HARVESTED = 'harvested',
}

export interface Batch {
    id: string;
    tankId: string;
    stockingDate: string;
    initialQuantity: number;
    currentQuantity: number;
    harvestedDate?: string | null;
    batchesStatus: BatchStatus | string;
    survivalRate?: number;
    totalMortality?: number;
    createdAt: string;
    tank: {
        id: string;
        tankNumber: number;
    }
}

export interface GetBatchResponse {
    data: {
        items: Batch[];
        total: number;
    }
}

export interface CreateBatchPayload {
    tankId: string;
    initialQuantity: number;
    stockingDate: string;
}

export type BatchTimelineEventType =
    | 'stocking'
    | 'transfer_in'
    | 'transfer_out'
    | 'sale'
    | 'mortality'
    | 'harvest';

export type BatchTimelineDirection = 'in' | 'out' | 'neutral';

export interface BatchReportBatchInfo {
    id: string;
    tankId: string;
    tankNumber: number;
    batchesStatus: BatchStatus | string;
    stockingDate: string;
    harvestedDate: string | null;
    daysInCulture: number;
    initialQuantity: number;
    currentQuantity: number;
}

export interface BatchReportSummary {
    totalAccountedIn: number;
    totalSold: number;
    totalMortality: number;
    totalTransferredOut: number;
    totalTransferredIn: number;
    survivalRate: number;
    mortalityRate: number;
    saleRate: number;
    movementsCount: number;
}

export interface BatchTimelineEvent {
    id: string;
    type: BatchTimelineEventType;
    direction: BatchTimelineDirection;
    date: string;
    quantity: number;
    runningBalance: number;
    sourceTankNumber: number | null;
    destinationTankNumber: number | null;
    notes: string | null;
}

export interface BatchReport {
    batch: BatchReportBatchInfo;
    summary: BatchReportSummary;
    timeline: BatchTimelineEvent[];
}

export interface GetBatchReportResponse {
    data: BatchReport;
}

export type BatchAnalyticsPeriod = 'month' | 'year' | 'all';

export interface TankMortalityRankingItem {
    tankId: string;
    tankNumber: number;
    totalMortality: number;
    totalAccountedIn: number;
    mortalityRate: number;
    survivalRate: number;
    batchesCount: number;
}

export interface BatchAnalytics {
    harvestedBatchesCount: number;
    activeBatchesCount: number;
    totalSoldHistorical: number;
    totalMortalityHistorical: number;
    avgSurvivalRate: number | null;
    weightedSurvivalRate: number | null;
    avgDaysInCulture: number | null;
    minDaysInCulture: number | null;
    maxDaysInCulture: number | null;
    tankMortalityRanking: TankMortalityRankingItem[];
}

export interface GetBatchAnalyticsResponse {
    data: BatchAnalytics;
}
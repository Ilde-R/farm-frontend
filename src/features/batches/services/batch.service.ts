import { api } from "@/core/api/axios.config";
import { handleApiError } from "@/core/api/errors";
import {
    Batch,
    BatchAnalytics,
    BatchAnalyticsPeriod,
    BatchReport,
    CreateBatchPayload,
    GetBatchAnalyticsResponse,
    GetBatchReportResponse,
    GetBatchResponse,
} from "../types/batch";

export async function createBatchService(data: CreateBatchPayload): Promise<Batch> {
    try {
        const response = await api.post('/batches', data)
        return response.data.data;
    } catch (error) {
        handleApiError(error, 'Error al registrar lote')
    }
}

export interface GetBatchesParams {
    page?: number;
    limit?: number;
    tankId?: string;
}

export async function getBatchesService(params: GetBatchesParams = {}): Promise<GetBatchResponse> {
    const { page = 1, limit = 100, tankId } = params;
    try {
        const response = await api.get('/batches', {
            params: {
                page,
                limit,
                ...(tankId ? { tankId } : {}),
            },
        });
        return response.data;
    } catch (error) {
        handleApiError(error, 'Error al obtener lotes');
    }
}

export async function harvestBatchService(batchId: string) {
    try {
        await api.post(`/batches/${batchId}/harvest`)
    } catch (error)  {
        handleApiError(error, 'Error al cosechar el lote')
    }
}

export async function getBatchReportService(batchId: string): Promise<BatchReport> {
    try {
        const response = await api.get<GetBatchReportResponse>(`/batches/${batchId}/report`);
        return response.data.data;
    } catch (error) {
        handleApiError(error, 'Error al obtener el reporte del lote');
    }
}

export async function getBatchAnalyticsService(
    period: BatchAnalyticsPeriod = 'all',
): Promise<BatchAnalytics> {
    try {
        const response = await api.get<GetBatchAnalyticsResponse>('/batches/analytics', {
            params: { period },
        });
        return response.data.data;
    } catch (error) {
        handleApiError(error, 'Error al obtener el rendimiento histórico');
    }
}

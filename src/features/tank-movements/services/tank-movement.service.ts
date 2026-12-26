import { api } from "@/core/api/axios.config";
import { handleApiError } from "@/core/api/errors";
import {
    CreateTankMovementOutflowPayload,
    CreateTankMovementTransferPayload,
    GetGlobalTankMovementsResponse,
    GetTankMovementsResponse,
    GlobalTankMovementsData,
    GlobalTankMovementsParams,
    TankMovement,
} from "../types/tank-movement";

export async function createTankMovementTransferService(data: CreateTankMovementTransferPayload): Promise<TankMovement>{
    try {
        const response = await api.post('/tank-movements/transfers', data)
        return response.data.data;
    } catch (error) {
        handleApiError(error, 'Error al registrar la transferencia')
    }
}

export async function createTankMovementOutflowsService(data: CreateTankMovementOutflowPayload): Promise<TankMovement> {
    try {
        const response = await api.post('/tank-movements/outflows', data)
        return response.data.data
    } catch (error) {
        handleApiError(error, 'Error al registra el movimiento')        
    }
}

export async function getTankMovementService(
    tankId: string,
    filters?: { from?: string; to?: string },
): Promise<GetTankMovementsResponse> {
    try {
        const response = await api.get(`/tanks/${tankId}/movements`, {
            params: filters,
        });
        return response.data;
    } catch (error) {
        handleApiError(error, 'Error al obtener los movimientos')
    }
}

export async function getGlobalTankMovementsService(
    params: GlobalTankMovementsParams = {},
): Promise<GlobalTankMovementsData> {
    try {
        const cleanParams: Record<string, string | number> = {
            page: params.page ?? 1,
            limit: params.limit ?? 30,
        };
        if (params.movementType) cleanParams.movementType = params.movementType;
        if (params.tankId) cleanParams.tankId = params.tankId;
        if (params.batchId) cleanParams.batchId = params.batchId;
        if (params.from) cleanParams.from = params.from;
        if (params.to) cleanParams.to = params.to;
        if (params.search?.trim()) cleanParams.search = params.search.trim();

        const response = await api.get<GetGlobalTankMovementsResponse>(
            '/tank-movements',
            { params: cleanParams },
        );
        return response.data.data;
    } catch (error) {
        handleApiError(error, 'Error al obtener la bitácora de movimientos');
    }
}
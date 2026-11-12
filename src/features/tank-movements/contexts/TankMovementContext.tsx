import { logger } from "@/core/utils/logger";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { createContext, PropsWithChildren, useCallback, useContext, useRef, useState } from "react";
import { createTankMovementOutflowsService, createTankMovementTransferService, getTankMovementService } from "../services/tank-movement.service";
import {
    CreateTankMovementOutflowPayload,
    CreateTankMovementTransferPayload,
    GetTankMovementsResponse,
} from "../types/tank-movement";

type TankMovementsData = GetTankMovementsResponse["data"];

interface TankMovementContextType {
    tankMovements: TankMovementsData | null
    isLoading: boolean
    fetchTankMovements: (tankId: string, filters?: { from?: string; to?: string }) => Promise<void>
    createTankMovementTransfer: (data: CreateTankMovementTransferPayload) => Promise<void>
    createTankMovementOutflows: (data: CreateTankMovementOutflowPayload) => Promise<void>
}

const TankMovementContext = createContext<TankMovementContextType | null>(null);


export function useTankMovement() {
    const value = useContext(TankMovementContext);
    if(!value) {
        throw new Error("useTankMovement must be wrapped in a <TankMovementProvider />")
    }
    return value
}

export function TankMovementProvider({children}: PropsWithChildren) {
    const {token} = useSession();

    const [tankMovements, setTankMovements] = useState<TankMovementsData | null>(null);
    const [isLoading, setIsLoading] = useState(false)
    // Monotonic id so a slow response for a previous tank can't overwrite the latest one.
    const latestRequestRef = useRef(0);

    const fetchTankMovements = useCallback(async (
        tankId: string,
        filters?: { from?: string; to?: string },
    ) => {
        if (!token) throw new Error("No autenticado");
        if (!tankId) throw new Error("Se requiere el ID del tanque para consultar sus movimientos.");

        const requestId = latestRequestRef.current + 1;
        latestRequestRef.current = requestId;

        try {
            setIsLoading(true);
            const response = await getTankMovementService(tankId, filters);
            if (latestRequestRef.current === requestId) {
                setTankMovements(response.data);
            }
        } catch (error) {
            logger.error('Error al obtener los movimientos del tanque', error);
            throw error;
        } finally {
            if (latestRequestRef.current === requestId) {
                setIsLoading(false);
            }
        }
    }, [token]);

    return (
        <TankMovementContext.Provider
        value={{
            tankMovements,
            isLoading,

            //Obtener
            fetchTankMovements,

            // Transferencua
            createTankMovementTransfer: async (data: CreateTankMovementTransferPayload) => {
                setIsLoading(true);
                try {
                    await createTankMovementTransferService(data);
                    latestRequestRef.current += 1;
                    setTankMovements(null);
                } catch (error) {
                    logger.error('Error al crear el movimiento de transferencia', error)
                    throw error 
                } finally {
                    setIsLoading(false);
                }
            },

            // Movimiento normal
            createTankMovementOutflows: async (data: CreateTankMovementOutflowPayload) => {
                setIsLoading(true);
                try {
                    await createTankMovementOutflowsService(data);
                    latestRequestRef.current += 1;
                    setTankMovements(null);
                } catch (error) {
                    logger.error('Error al crear el movimiento', error)
                    throw error
                } finally {
                    setIsLoading(false);
                }
            }
        }}
        >
            {children}
        </TankMovementContext.Provider>
    )
}
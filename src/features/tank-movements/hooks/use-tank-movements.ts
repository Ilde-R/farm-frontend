import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { batchKeys } from "@/features/batches/hooks/use-batches";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { tankKeys } from "@/features/tanks/hooks/use-tanks";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  createTankMovementOutflowsService,
  createTankMovementTransferService,
  getTankMovementService,
} from "../services/tank-movement.service";
import type {
  CreateTankMovementOutflowPayload,
  CreateTankMovementTransferPayload,
} from "../types/tank-movement";

export const tankMovementKeys = {
  all: ["tank-movements"] as const,
  detail: (tankId: string, filters?: { from?: string; to?: string }) =>
    [...tankMovementKeys.all, tankId, filters ?? {}] as const,
};

export function useTankMovements(
  tankId?: string,
  filters?: { from?: string; to?: string },
) {
  const { token } = useSession();

  const query = useQuery({
    queryKey: tankMovementKeys.detail(tankId ?? "", filters),
    queryFn: () => getTankMovementService(tankId!, filters),
    enabled: !!token && !!tankId,
  });

  const { refetch } = query;

  const fetchTankMovements = useCallback(async () => {
    if (!tankId) return;
    await refetch({ throwOnError: true });
  }, [refetch, tankId]);

  return {
    tankMovements: query.data?.data ?? null,
    isLoading: query.isFetching,
    isLoaded: query.isFetched,
    error: query.error
      ? getErrorMessage(
          query.error,
          "No se pudieron cargar los movimientos del tanque.",
        )
      : null,
    fetchTankMovements,
  };
}

export function useCreateTankMovementTransfer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTankMovementTransferPayload) =>
      createTankMovementTransferService(data),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tankMovementKeys.all }),
        queryClient.invalidateQueries({ queryKey: batchKeys.all }),
        queryClient.invalidateQueries({ queryKey: tankKeys.list() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]);
    },
  });
}

export function useCreateTankMovementOutflows() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTankMovementOutflowPayload) =>
      createTankMovementOutflowsService(data),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tankMovementKeys.all }),
        queryClient.invalidateQueries({ queryKey: batchKeys.all }),
        queryClient.invalidateQueries({ queryKey: tankKeys.list() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]);
    },
  });
}

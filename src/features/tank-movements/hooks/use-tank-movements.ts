import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { batchKeys } from "@/features/batches/hooks/use-batches";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { tankKeys } from "@/features/tanks/hooks/use-tanks";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import {
  createTankMovementOutflowsService,
  createTankMovementTransferService,
  getGlobalTankMovementsService,
  getTankMovementService,
} from "../services/tank-movement.service";
import type {
  CreateTankMovementOutflowPayload,
  CreateTankMovementTransferPayload,
  GlobalTankMovementsParams,
} from "../types/tank-movement";

export const tankMovementKeys = {
  all: ["tank-movements"] as const,
  detail: (tankId: string, filters?: { from?: string; to?: string }) =>
    [...tankMovementKeys.all, tankId, filters ?? {}] as const,
  global: (filters: Omit<GlobalTankMovementsParams, "page">) =>
    [...tankMovementKeys.all, "global", filters] as const,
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

export function useGlobalTankMovements(
  filters: Omit<GlobalTankMovementsParams, "page">,
) {
  const { token } = useSession();
  const limit = filters.limit ?? 30;

  const query = useInfiniteQuery({
    queryKey: tankMovementKeys.global(filters),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getGlobalTankMovementsService({
        ...filters,
        page: pageParam,
        limit,
      }),
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.limit;
      return loaded < lastPage.total ? lastPage.page + 1 : undefined;
    },
    enabled: !!token,
    staleTime: 30_000,
  });

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  const firstPage = query.data?.pages[0];

  return {
    items,
    total: firstPage?.total ?? 0,
    summary: firstPage?.summary ?? {
      salesQuantity: 0,
      mortalityQuantity: 0,
      transfersQuantity: 0,
    },
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: Boolean(query.hasNextPage),
    error: query.error
      ? getErrorMessage(
          query.error,
          "No se pudo cargar la bitácora de movimientos.",
        )
      : null,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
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

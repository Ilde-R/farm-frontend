import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { tankKeys } from "@/features/tanks/hooks/use-tanks";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  createBatchService,
  getBatchesService,
  harvestBatchService,
} from "../services/batch.service";
import type { Batch, CreateBatchPayload } from "../types/batch";

export const batchKeys = {
  all: ["batches"] as const,
  list: (tankId?: string) =>
    tankId
      ? ([...batchKeys.all, "list", tankId] as const)
      : ([...batchKeys.all, "list"] as const),
};

async function fetchAllBatches(tankId?: string): Promise<Batch[]> {
  const pageSize = 100;
  const firstPage = await getBatchesService({ page: 1, limit: pageSize, tankId });
  const pageCount = Math.ceil(firstPage.data.total / pageSize);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      getBatchesService({ page: index + 2, limit: pageSize, tankId }),
    ),
  );

  return [
    ...firstPage.data.items,
    ...remainingPages.flatMap((response) => response.data.items),
  ];
}

export function useBatches() {
  const { token } = useSession();

  const query = useQuery({
    queryKey: batchKeys.list(),
    queryFn: () => fetchAllBatches(),
    enabled: !!token,
  });

  const { refetch } = query;

  const fetchBatches = useCallback(async () => {
    await refetch({ throwOnError: true });
  }, [refetch]);

  return {
    batches: query.data ?? [],
    isLoading: query.isFetching,
    isLoaded: query.isFetched,
    error: query.error
      ? getErrorMessage(query.error, "No se pudieron cargar los lotes.")
      : null,
    fetchBatches,
  };
}

export function useTankBatches(tankId?: string) {
  const { token } = useSession();

  const query = useQuery({
    queryKey: batchKeys.list(tankId),
    queryFn: () => fetchAllBatches(tankId),
    enabled: !!token && !!tankId,
  });

  const { refetch } = query;

  const fetchBatches = useCallback(async () => {
    if (!tankId) return;
    await refetch({ throwOnError: true });
  }, [refetch, tankId]);

  return {
    batches: query.data ?? [],
    isLoading: query.isFetching,
    isLoaded: query.isFetched,
    error: query.error
      ? getErrorMessage(query.error, "No se pudieron cargar los lotes.")
      : null,
    fetchBatches,
  };
}

export function useCreateBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateBatchPayload) => createBatchService(data),
    onSuccess: async (newBatch) => {
      queryClient.setQueryData<Batch[]>(batchKeys.list(newBatch.tankId), (previous) =>
        previous ? [...previous, newBatch] : [newBatch],
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: batchKeys.all }),
        queryClient.invalidateQueries({ queryKey: tankKeys.list() }),
      ]);
    },
  });
}

export function useHarvestBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (batchId: string) => harvestBatchService(batchId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: batchKeys.all }),
        queryClient.invalidateQueries({ queryKey: tankKeys.list() }),
      ]);
    },
  });
}

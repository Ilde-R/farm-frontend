import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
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
  list: () => [...batchKeys.all, "list"] as const,
};

async function fetchAllBatches(): Promise<Batch[]> {
  const pageSize = 10;
  const firstPage = await getBatchesService(1, pageSize);
  const pageCount = Math.ceil(firstPage.data.total / pageSize);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      getBatchesService(index + 2, pageSize),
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
    queryFn: fetchAllBatches,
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

export function useCreateBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateBatchPayload) => createBatchService(data),
    onSuccess: (newBatch) => {
      queryClient.setQueryData<Batch[]>(batchKeys.list(), (previous) =>
        previous ? [...previous, newBatch] : [newBatch],
      );
    },
  });
}

export function useHarvestBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (batchId: string) => {
      await harvestBatchService(batchId);
      return fetchAllBatches();
    },
    onSuccess: (batches) => {
      queryClient.setQueryData<Batch[]>(batchKeys.list(), batches);
    },
  });
}

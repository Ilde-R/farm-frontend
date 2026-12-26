import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { tankKeys } from "@/features/tanks/hooks/use-tanks";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  createBatchService,
  getBatchAnalyticsService,
  getBatchesService,
  getBatchReportService,
  harvestBatchService,
} from "../services/batch.service";
import type {
  Batch,
  BatchAnalyticsPeriod,
  CreateBatchPayload,
} from "../types/batch";

export const batchKeys = {
  all: ["batches"] as const,
  list: (tankId?: string) =>
    tankId
      ? ([...batchKeys.all, "list", tankId] as const)
      : ([...batchKeys.all, "list"] as const),
  report: (batchId: string) => [...batchKeys.all, "report", batchId] as const,
  analytics: (period: BatchAnalyticsPeriod) =>
    [...batchKeys.all, "analytics", period] as const,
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

export function useBatchReport(batchId?: string) {
  const { token } = useSession();

  const query = useQuery({
    queryKey: batchKeys.report(batchId ?? ""),
    queryFn: () => getBatchReportService(batchId!),
    enabled: !!token && !!batchId,
    staleTime: 30_000,
  });

  const { refetch } = query;

  const fetchReport = useCallback(async () => {
    if (!batchId) return;
    await refetch({ throwOnError: true });
  }, [refetch, batchId]);

  return {
    report: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error
      ? getErrorMessage(query.error, "No se pudo cargar el reporte del lote.")
      : null,
    fetchReport,
  };
}

export function useBatchAnalytics(period: BatchAnalyticsPeriod = "all") {
  const { token } = useSession();

  const query = useQuery({
    queryKey: batchKeys.analytics(period),
    queryFn: () => getBatchAnalyticsService(period),
    enabled: !!token,
    staleTime: 30_000,
  });

  const { refetch } = query;

  const fetchAnalytics = useCallback(async () => {
    await refetch({ throwOnError: true });
  }, [refetch]);

  return {
    analytics: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error
      ? getErrorMessage(
          query.error,
          "No se pudo cargar el rendimiento histórico.",
        )
      : null,
    fetchAnalytics,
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
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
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
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]);
    },
  });
}

import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { getDashboardSummaryService } from "../services/dashboard.service";
import type { DashboardPeriod } from "../types/dashboard";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: (period: DashboardPeriod) =>
    [...dashboardKeys.all, "summary", period] as const,
};

export function useDashboardSummary(period: DashboardPeriod) {
  const { token } = useSession();

  const query = useQuery({
    queryKey: dashboardKeys.summary(period),
    queryFn: () => getDashboardSummaryService(period),
    enabled: !!token,
    staleTime: 30_000,
    placeholderData: (previousData) => previousData,
  });

  const { refetch } = query;

  const fetchSummary = useCallback(async () => {
    await refetch({ throwOnError: true });
  }, [refetch]);

  return {
    summary: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isLoaded: query.isFetched,
    error: query.error
      ? getErrorMessage(query.error, "No se pudo cargar el resumen.")
      : null,
    fetchSummary,
  };
}

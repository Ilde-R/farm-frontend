import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { subscriptionKeys } from "@/features/subscriptions/hooks/use-subscription";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  createTankService,
  deleteTankService,
  getTanksService,
  updateTankService,
} from "../services/tank.service";
import type { CreateTankPayload, Tank, UpdateTankPayload } from "../types/tank";

export const tankKeys = {
  all: ["tanks"] as const,
  list: () => [...tankKeys.all, "list"] as const,
};

async function fetchAllTanks(): Promise<Tank[]> {
  const pageSize = 100;
  const firstPage = await getTanksService({ page: 1, limit: pageSize });
  const total = firstPage.data.total ?? firstPage.data.items.length;
  const pageCount = Math.ceil(total / pageSize);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      getTanksService({ page: index + 2, limit: pageSize }),
    ),
  );

  return [
    ...(firstPage.data.items ?? []),
    ...remainingPages.flatMap((response) => response.data.items ?? []),
  ];
}

export function useTanks() {
  const { token } = useSession();

  const query = useQuery({
    queryKey: tankKeys.list(),
    queryFn: fetchAllTanks,
    enabled: !!token,
  });

  const { refetch } = query;

  // Mirrors the old context: errors are exposed through `error`, not thrown.
  const fetchTanks = useCallback(async () => {
    await refetch();
  }, [refetch]);

  return {
    tanks: query.data ?? [],
    isLoading: query.isFetching,
    isLoaded: query.isFetched,
    error: query.error
      ? getErrorMessage(query.error, "No se pudieron cargar los tanques.")
      : null,
    fetchTanks,
  };
}

export function useCreateTank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTankPayload) => createTankService(data),
    onSuccess: (newTank) => {
      const normalizedTank: Tank = {
        ...newTank,
        activeBatch: newTank.activeBatch ?? null,
      };
      queryClient.setQueryData<Tank[]>(tankKeys.list(), (previous) =>
        previous ? [...previous, normalizedTank] : [normalizedTank],
      );
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
    },
  });
}

export function useUpdateTank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      tankId,
      data,
    }: {
      tankId: string;
      data: UpdateTankPayload;
    }) => updateTankService(tankId, data),
    onSuccess: (updatedTank) => {
      queryClient.setQueryData<Tank[]>(tankKeys.list(), (previous) =>
        previous?.map((tank) =>
          tank.id === updatedTank.id
            ? {
                ...tank,
                ...updatedTank,
                activeBatch:
                  updatedTank.activeBatch !== undefined
                    ? updatedTank.activeBatch
                    : tank.activeBatch,
              }
            : tank,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteTank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (tankId: string) => deleteTankService(tankId),
    onSuccess: (_data, tankId) => {
      queryClient.setQueryData<Tank[]>(tankKeys.list(), (previous) =>
        previous?.filter((tank) => tank.id !== tankId),
      );
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
    },
  });
}

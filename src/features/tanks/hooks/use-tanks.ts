import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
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

export function useTanks() {
  const { token } = useSession();

  const query = useQuery({
    queryKey: tankKeys.list(),
    queryFn: async () => {
      const response = await getTanksService();
      return response.data.items ?? [];
    },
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
    },
  });
}

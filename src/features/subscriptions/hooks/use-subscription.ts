import { getErrorMessage } from "@/core/utils/errors";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { getSubscriptionMeService } from "../services/subscription.service";

export const subscriptionKeys = {
  all: ["subscriptions"] as const,
  me: () => [...subscriptionKeys.all, "me"] as const,
};

export function useSubscriptionMe() {
  const { token } = useSession();

  const query = useQuery({
    queryKey: subscriptionKeys.me(),
    queryFn: getSubscriptionMeService,
    enabled: !!token,
    staleTime: 60_000,
  });

  const { refetch } = query;

  const fetchSubscription = useCallback(async () => {
    const result = await refetch({ throwOnError: true });
    return result.data ?? null;
  }, [refetch]);

  return {
    subscription: query.data ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error
      ? getErrorMessage(
          query.error,
          "No se pudo cargar la información de tu suscripción.",
        )
      : null,
    fetchSubscription,
  };
}

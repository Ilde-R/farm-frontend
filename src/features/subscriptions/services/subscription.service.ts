import { api } from "@/core/api/axios.config";
import { handleApiError } from "@/core/api/errors";
import type {
  GetSubscriptionMeResponse,
  SubscriptionMe,
} from "../types/subscription";

export async function getSubscriptionMeService(): Promise<SubscriptionMe> {
  try {
    const response = await api.get<GetSubscriptionMeResponse>(
      "/subscriptions/me",
    );
    return response.data.data;
  } catch (error) {
    handleApiError(error, "No se pudo obtener la información de tu suscripción");
  }
}

import { api } from "@/core/api/axios.config";
import { handleApiError } from "@/core/api/errors";
import type {
  DashboardPeriod,
  DashboardSummary,
  GetDashboardSummaryResponse,
} from "../types/dashboard";

export async function getDashboardSummaryService(
  period: DashboardPeriod = "month",
): Promise<DashboardSummary> {
  try {
    const response = await api.get<GetDashboardSummaryResponse>(
      "/dashboard/summary",
      { params: { period } },
    );
    return response.data.data;
  } catch (error) {
    handleApiError(error, "No se pudo cargar el resumen de la granja");
  }
}

import { api } from "@/core/api/axios.config";
import { handleApiError } from "@/core/api/errors";
import {
  DeleteProfileResponse,
  GetProfileResponse,
  UpdateProfilePayload,
  User,
} from "../types/users";

export async function getProfileService(): Promise<User> {
  try {
    const response = await api.get<GetProfileResponse>("/users/profile");
    return response.data.data;
  } catch (error) {
    handleApiError(error, "Error al obtener el perfil");
  }
}

export async function updateProfile(data: UpdateProfilePayload): Promise<User> {
  try {
    const response = await api.patch<GetProfileResponse>("/users/profile", data);
    return response.data.data;
  } catch (error) {
    handleApiError(error, "Error al actualizar el perfil");
  }
}

export async function deleteProfileService(): Promise<DeleteProfileResponse["data"]> {
  try {
    const response = await api.delete<DeleteProfileResponse>("/users/profile");
    return response.data.data;
  } catch (error) {
    handleApiError(error, "Error al eliminar la cuenta");
  }
}
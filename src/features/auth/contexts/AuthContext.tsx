import { queryClient } from "@/core/api/query-client";
import { onSessionExpired, onTokenRefreshed } from "@/core/api/session-events";
import { setStorageItemAsync, useStorageState } from "@/core/hooks/useStorageState";
import { logger } from "@/core/utils/logger";
import { registerPushToken, unregisterPushToken } from "@/core/utils/notifications";
import { loginService, logoutService, registerService } from "@/features/auth/services/auth.service";
import {
  LoginPayload,
  RegisterPayload
} from "@/features/auth/types/auth";
import {
  deleteProfileService,
  getProfileService,
  updateProfile,
} from "@/features/users/services/user.service";
import { UpdateProfilePayload, User } from "@/features/users/types/users";
import { createContext, use, useCallback, useEffect, useRef, type PropsWithChildren } from "react";

interface AuthContextType {
  signIn: (data: RegisterPayload) => Promise<void>;
  login: (data: LoginPayload) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (data: UpdateProfilePayload) => Promise<void>;
  refreshUser: () => Promise<User | null>;
  deleteAccount: () => Promise<void>;
  token: string | null;
  user: User | null;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useSession() {
  const value = use(AuthContext);
  if (!value) {
    throw new Error("useSession must be wrapped in a <SessionProvider />");
  }
  return value;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [[isLoading, token], setToken] = useStorageState("accessToken");
  const [[, userRaw], setUser] = useStorageState("authUser");
  const [, setRefreshToken] = useStorageState("refreshToken");
  const pushTokenRegisteredRef = useRef(false);

  const user = userRaw ? JSON.parse(userRaw) : null;

  useEffect(() => {
    const unsubscribeExpired = onSessionExpired(() => {
      pushTokenRegisteredRef.current = false;
      setToken(null);
      setUser(null);
      setRefreshToken(null);
      queryClient.clear();
    });

    const unsubscribeRefreshed = onTokenRefreshed((newToken) => {
      setToken(newToken);
    });

    return () => {
      unsubscribeExpired();
      unsubscribeRefreshed();
    };
  }, [setToken, setUser, setRefreshToken]);

  useEffect(() => {
    if (!token) {
      pushTokenRegisteredRef.current = false;
      return;
    }

    if (pushTokenRegisteredRef.current) return;
    pushTokenRegisteredRef.current = true;

    void registerPushToken();
  }, [token]);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!token) return null;
    try {
      const freshUser = await getProfileService();
      setUser(JSON.stringify(freshUser));
      return freshUser;
    } catch (error) {
      logger.warn("No se pudo sincronizar el perfil del usuario:", error);
      return null;
    }
  }, [token, setUser]);

  const deleteAccount = useCallback(async (): Promise<void> => {
    if (!token) return;
    await unregisterPushToken();
    await deleteProfileService();
    pushTokenRegisteredRef.current = false;
    setToken(null);
    setUser(null);
    setRefreshToken(null);
    queryClient.clear();
  }, [token, setToken, setUser, setRefreshToken]);

  return (
    <AuthContext.Provider
      value={{
        signIn: async (data: RegisterPayload) => {
          try {
            const response = await registerService(data);
            const { access_token, refresh_token, ...userData } = response;

            await Promise.all([
              setStorageItemAsync("accessToken", access_token),
              setStorageItemAsync("refreshToken", refresh_token),
            ]);

            setToken(access_token);
            setRefreshToken(refresh_token);
            setUser(JSON.stringify(userData));
          } catch (error) {
            logger.error("Error al registrarse", error);
            throw error;
          }
        },
        // Iniciar sesion
        login: async (data: LoginPayload) => {
          try {
            const response = await loginService(data);
            const { access_token, refresh_token, ...userData } = response;

            await Promise.all([
              setStorageItemAsync("accessToken", access_token),
              setStorageItemAsync("refreshToken", refresh_token),
            ]);

            setToken(access_token);
            setRefreshToken(refresh_token);
            setUser(JSON.stringify(userData));
          } catch (error) {
            logger.error("Error al iniciar sesion", error);
            throw error;
          }
        },
        // Cerrar sesion
        signOut: async () => {
          if (token) {
            await unregisterPushToken();
            try {
              await logoutService();
            } catch {
              // limpiar local aunque el backend falle
            }
          }
          pushTokenRegisteredRef.current = false;
          setToken(null);
          setUser(null);
          setRefreshToken(null);
          queryClient.clear();
        },
        // Actualizar usuario
        updateUser: async (data: UpdateProfilePayload) => {
          try {
            const updatedUser = await updateProfile(data);
            setUser(JSON.stringify(updatedUser));
          } catch (error) {
            logger.error("Error al actualizar el perfil", error);
            throw error;
          }
        },
        refreshUser,
        deleteAccount,
        token,
        user,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
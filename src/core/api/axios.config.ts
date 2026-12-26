import { logger } from '@/core/utils/logger';
import axios from 'axios';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';
import {
  emitSessionExpired,
  emitSubscriptionBlocked,
  emitTokenRefreshed,
} from './session-events';

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  timeout: 10000,
});

let isRefreshing = false;
let isAlertVisible = false;
let isSubscriptionAlertVisible = false;
let isViewingSubscriptionScreen = false;
let lastSubscriptionAlertAt = 0;
const SUBSCRIPTION_ALERT_COOLDOWN_MS = 10_000;

export function setViewingSubscriptionScreen(viewing: boolean) {
  isViewingSubscriptionScreen = viewing;
}
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

/**
 * Renueva el access token usando el refreshToken almacenado.
 * Reutiliza la cola en curso si ya hay un refresh activo (evita race conditions
 * entre peticiones HTTP y reconexiones WebSocket por código 4001).
 */
export async function refreshAccessToken(): Promise<string> {
  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    });
  }

  isRefreshing = true;

  try {
    const refreshToken = await SecureStore.getItemAsync('refreshToken');
    if (!refreshToken) throw new Error('No hay refresh token');

    const response = await axios.post(`${api.defaults.baseURL}/auth/refresh`, {
      refreshToken,
    });

    const newAccessToken: string = response.data.data.access_token;
    const newRefreshToken: string = response.data.data.refresh_token;

    await SecureStore.setItemAsync('accessToken', newAccessToken);
    await SecureStore.setItemAsync('refreshToken', newRefreshToken);

    emitTokenRefreshed(newAccessToken);
    processQueue(null, newAccessToken);

    return newAccessToken;
  } catch (refreshError) {
    processQueue(refreshError, null);

    await SecureStore.deleteItemAsync('accessToken');
    await SecureStore.deleteItemAsync('refreshToken');

    emitSessionExpired();

    if (!isAlertVisible) {
      isAlertVisible = true;
      Alert.alert(
        'Sesión expirada',
        'Tu sesión ha caducado. Por favor, inicia sesión nuevamente.',
        [
          {
            text: 'Iniciar sesión',
            onPress: () => {
              isAlertVisible = false;
              router.replace('/(auth)/login');
            },
          },
        ],
        { cancelable: false }
      );
    }

    throw refreshError;
  } finally {
    isRefreshing = false;
  }
}

api.interceptors.request.use(
  async (config) => {
    try {
      const token = await SecureStore.getItemAsync('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      logger.error('Error al leer el token en el interceptor', error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => {
    if (!response.config.url?.includes('/subscriptions/me')) {
      lastSubscriptionAlertAt = 0;
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const isAuthRoute =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/forgot-password') ||
      originalRequest.url?.includes('/auth/reset-password');

    if (
      error.response?.status === 402 &&
      !originalRequest.url?.includes('/subscriptions/me')
    ) {
      const code =
        typeof error.response?.data?.code === 'string'
          ? error.response.data.code
          : undefined;
      const rawMessage = error.response?.data?.message;
      const message = Array.isArray(rawMessage)
        ? rawMessage.join('\n')
        : typeof rawMessage === 'string'
          ? rawMessage
          : 'Tu suscripción requiere atención para continuar.';

      emitSubscriptionBlocked({ code, message });

      const now = Date.now();
      const canShowAlert =
        !isSubscriptionAlertVisible &&
        !isViewingSubscriptionScreen &&
        now - lastSubscriptionAlertAt > SUBSCRIPTION_ALERT_COOLDOWN_MS;

      if (canShowAlert) {
        isSubscriptionAlertVisible = true;
        lastSubscriptionAlertAt = now;
        Alert.alert(
          'Suscripción requerida',
          message,
          [
            {
              text: 'Cerrar',
              style: 'cancel',
              onPress: () => {
                isSubscriptionAlertVisible = false;
                lastSubscriptionAlertAt = Date.now();
              },
            },
            {
              text: 'Ver mi plan',
              onPress: () => {
                isSubscriptionAlertVisible = false;
                lastSubscriptionAlertAt = Date.now();
                router.navigate('/(app)/subscription');
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: () => {
              isSubscriptionAlertVisible = false;
              lastSubscriptionAlertAt = Date.now();
            },
          },
        );
      }

      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshAccessToken();
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
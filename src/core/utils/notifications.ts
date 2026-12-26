import { api } from "@/core/api/axios.config";
import { logger } from "@/core/utils/logger";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

type NotificationsModule = typeof import("expo-notifications");

const PUSH_TOKEN_STORAGE_KEY = "expoPushToken";
const ALERTS_CHANNEL_ID = "alerts";

let Notifications: NotificationsModule | null = null;

try {
  Notifications = require("expo-notifications");
} catch {
  // No disponible en entornos sin módulo nativo
}

async function ensureAndroidAlertsChannel(): Promise<void> {
  if (!Notifications || Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(ALERTS_CHANNEL_ID, {
    name: "Alertas",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
  });
}

export async function setupNotifications(): Promise<void> {
  if (!Notifications || Platform.OS === "web") return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  // En Android 13+, el canal debe crearse antes de solicitar permisos o el push token.
  await ensureAndroidAlertsChannel();
}

export async function getExpoPushToken(): Promise<string | null> {
  if (!Notifications || Platform.OS === "web") return null;

  if (!Device.isDevice) {
    logger.warn("[Notifications] Push tokens solo están disponibles en dispositivos físicos.");
    return null;
  }

  try {
    await ensureAndroidAlertsChannel();

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      logger.warn("[Notifications] Permiso de notificaciones denegado.");
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    const { data: expoPushToken } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );

    return expoPushToken;
  } catch (error) {
    logger.warn("[Notifications] No se pudo obtener el Expo Push Token:", error);
    return null;
  }
}

export async function registerPushToken(): Promise<string | null> {
  const token = await getExpoPushToken();
  if (!token) return null;

  const platform =
    Platform.OS === "android" || Platform.OS === "ios"
      ? Platform.OS
      : undefined;

  try {
    await api.post("/notifications/push-token", { token, platform });
    await SecureStore.setItemAsync(PUSH_TOKEN_STORAGE_KEY, token);
    return token;
  } catch (error) {
    logger.warn("[Notifications] Error al registrar el push token en el backend:", error);
    return null;
  }
}

export async function unregisterPushToken(): Promise<void> {
  if (Platform.OS === "web") return;

  try {
    const storedToken = await SecureStore.getItemAsync(PUSH_TOKEN_STORAGE_KEY);
    const token = storedToken ?? (await getExpoPushToken());

    if (token) {
      await api.delete("/notifications/push-token", { data: { token } });
    }
  } catch (error) {
    logger.warn("[Notifications] Error al eliminar el push token en el backend:", error);
  } finally {
    try {
      await SecureStore.deleteItemAsync(PUSH_TOKEN_STORAGE_KEY);
    } catch {
      // Ignorar si ya no existe en SecureStore
    }
  }
}

export type SensorAlertNotificationType =
  | "pressure_alert"
  | "device_offline"
  | "device_online";

export interface PressureAlertNotificationData {
  type: SensorAlertNotificationType;
  blowerId?: string;
  blowerConfigId?: string;
  psi?: number;
  threshold?: number;
  isAlert?: boolean;
}

const SENSOR_NOTIFICATION_TYPES = new Set<string>([
  "pressure_alert",
  "device_offline",
  "device_online",
]);

function extractPressureAlertData(
  data: Record<string, unknown> | undefined,
): PressureAlertNotificationData | null {
  if (!data || typeof data.type !== "string" || !SENSOR_NOTIFICATION_TYPES.has(data.type)) {
    return null;
  }
  return data as unknown as PressureAlertNotificationData;
}

export function subscribeToPressureAlertResponses(
  onPressureAlert: (data: PressureAlertNotificationData) => void,
): () => void {
  if (!Notifications || Platform.OS === "web") {
    return () => {};
  }

  let handledResponseId: string | null = null;

  const handleResponse = (
    response: import("expo-notifications").NotificationResponse | null,
  ) => {
    if (!response) return;
    const responseId = response.notification.request.identifier;
    if (handledResponseId === responseId) return;

    const alertData = extractPressureAlertData(
      response.notification.request.content.data as Record<string, unknown> | undefined,
    );
    if (alertData) {
      handledResponseId = responseId;
      onPressureAlert(alertData);
    }
  };

  void Notifications.getLastNotificationResponseAsync()
    .then(handleResponse)
    .catch(() => {});

  const subscription =
    Notifications.addNotificationResponseReceivedListener(handleResponse);

  return () => {
    subscription.remove();
  };
}

export async function sendNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  if (!Notifications || Platform.OS === "web") return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data ?? {},
    },
    trigger: null,
  });
}

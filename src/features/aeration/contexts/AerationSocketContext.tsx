import {
  WsEventType,
  type DeviceInfoEvent,
  type DeviceOfflineEvent,
  type DeviceOnlineEvent,
  type PressureReading,
  type UpdateThresholdEvent,
} from "@/features/aeration/types/aeration-socket";
import { useSession } from "@/features/auth/contexts/AuthContext";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import { aerationSocketService } from "../services/aeration-socket.service";
import { getAerationDevicesService } from "../services/aeration.service";
import type { Aeration, AerationConfig } from "../types/aeration";

export interface LivePressureReading extends PressureReading {
  receivedAt: number;
}

interface SocketContextType {
  latestReadings: Map<string, LivePressureReading>;
  onlineDevices: Set<string>;
  offlineDevices: Set<string>;
  thresholds: Map<string, number>;
  devices: Aeration[];
  devicesLoading: boolean;
  devicesLoaded: boolean;
  devicesError: string | null;
  refreshDevices: () => Promise<void>;
  applyDeviceConfig: (
    blowerId: string,
    config: Partial<AerationConfig>,
  ) => void;
}

const SocketContext = createContext<SocketContextType | null>(null);

export function useSocket() {
  const value = use(SocketContext);
  if (!value) {
    throw new Error("useSocket must be wrapped in <SocketProvider>");
  }
  return value;
}

export function SocketProvider({ children }: PropsWithChildren) {
  const { token } = useSession();
  const [prevToken, setPrevToken] = useState(token);
  const [latestReadings, setLatestReadings] = useState(
    () => new Map<string, LivePressureReading>(),
  );
  const [onlineDevices, setOnlineDevices] = useState(() => new Set<string>());
  const [offlineDevices, setOfflineDevices] = useState(() => new Set<string>());
  const [thresholds, setThresholds] = useState(() => new Map<string, number>());
  const [devices, setDevices] = useState<Aeration[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(Boolean(token));
  const [devicesLoaded, setDevicesLoaded] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  if (prevToken !== token) {
    setPrevToken(token);
    if (!token) {
      setLatestReadings(new Map());
      setOnlineDevices(new Set());
      setOfflineDevices(new Set());
      setThresholds(new Map());
      setDevices([]);
      setDevicesError(null);
      setDevicesLoading(false);
      setDevicesLoaded(false);
    } else if (devices.length === 0) {
      setDevicesLoading(true);
    }
  }

  const refreshDevices = useCallback(async () => {
    if (!token) return;
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const request = (async () => {
      try {
        const data = await getAerationDevicesService();
        const deviceList = Array.isArray(data) ? data : [];
        setDevicesError(null);
        setDevices(deviceList);
        setThresholds(() => {
          const next = new Map<string, number>();
          for (const device of deviceList) {
            const config = device.blowerConfig;
            if (
              config?.blowerId &&
              typeof config.currentThreshold === "number" &&
              Number.isFinite(config.currentThreshold)
            ) {
              next.set(config.blowerId, config.currentThreshold);
            }
          }
          return next;
        });
      } catch (err) {
        setDevicesError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los dispositivos.",
        );
      } finally {
        setDevicesLoading(false);
        setDevicesLoaded(true);
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = request;
    return request;
  }, [token]);

  const applyDeviceConfig = useCallback(
    (blowerId: string, config: Partial<AerationConfig>) => {
      setDevices((prev) =>
        prev.map((device) =>
          device.blowerConfig?.blowerId === blowerId
            ? {
                ...device,
                blowerConfig: { ...device.blowerConfig, ...config },
              }
            : device,
        ),
      );
      const currentThreshold = config.currentThreshold;
      if (typeof currentThreshold === "number" && Number.isFinite(currentThreshold)) {
        setThresholds((prev) => {
          const next = new Map(prev);
          next.set(blowerId, currentThreshold);
          return next;
        });
      }
    },
    [],
  );

  useEffect(() => {
    if (!token) {
      aerationSocketService.disconnect();
      return;
    }

    aerationSocketService.connect(token);
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return refreshDevices();
      }
    });

    function onPressureReading(data: PressureReading) {
      setLatestReadings((prev) => {
        const next = new Map(prev);
        next.set(data.blowerId, { ...data, receivedAt: Date.now() });
        return next;
      });

      setOnlineDevices((prev) => {
        if (prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.add(data.blowerId);
        return next;
      });

      setOfflineDevices((prev) => {
        if (!prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.delete(data.blowerId);
        return next;
      });

      if (
        typeof data.currentThreshold === "number" &&
        Number.isFinite(data.currentThreshold)
      ) {
        const nextThreshold = data.currentThreshold;
        setThresholds((prev) => {
          if (prev.get(data.blowerId) === nextThreshold) return prev;
          const next = new Map(prev);
          next.set(data.blowerId, nextThreshold);
          return next;
        });
      }
    }

    function onDeviceOnline(data: DeviceOnlineEvent) {
      setOnlineDevices((prev) => {
        if (prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.add(data.blowerId);
        return next;
      });
      setOfflineDevices((prev) => {
        if (!prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.delete(data.blowerId);
        return next;
      });
    }

    function onDeviceOffline(data: DeviceOfflineEvent) {
      setOnlineDevices((prev) => {
        if (!prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.delete(data.blowerId);
        return next;
      });
      setOfflineDevices((prev) => {
        if (prev.has(data.blowerId)) return prev;
        const next = new Set(prev);
        next.add(data.blowerId);
        return next;
      });
      setLatestReadings((prev) => {
        if (!prev.has(data.blowerId)) return prev;
        const next = new Map(prev);
        next.delete(data.blowerId);
        return next;
      });
    }

    function onDeviceInfo(data: DeviceInfoEvent) {
      applyDeviceConfig(data.blowerId, {
        ...(data.firmwareVersion !== undefined && { firmwareVersion: data.firmwareVersion }),
        ...(data.wifiRssi !== undefined && { wifiRssi: data.wifiRssi }),
        ...(data.uptimeMs !== undefined && { uptimeMs: data.uptimeMs }),
        ...(data.freeHeap !== undefined && { freeHeap: data.freeHeap }),
      });
    }

    function onUpdateThreshold(data: UpdateThresholdEvent) {
      if (typeof data.threshold === "number" && Number.isFinite(data.threshold)) {
        applyDeviceConfig(data.blowerId, { currentThreshold: data.threshold });
      }
    }

    aerationSocketService.on(WsEventType.PRESSURE_READING, onPressureReading);
    aerationSocketService.on(WsEventType.DEVICE_ONLINE, onDeviceOnline);
    aerationSocketService.on(WsEventType.DEVICE_OFFLINE, onDeviceOffline);
    aerationSocketService.on(WsEventType.DEVICE_INFO, onDeviceInfo);
    aerationSocketService.on(WsEventType.UPDATE_THRESHOLD, onUpdateThreshold);

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        aerationSocketService.reconnectIfDisconnected();
      }
    });

    return () => {
      active = false;
      appStateSub.remove();
      aerationSocketService.off(WsEventType.PRESSURE_READING, onPressureReading);
      aerationSocketService.off(WsEventType.DEVICE_ONLINE, onDeviceOnline);
      aerationSocketService.off(WsEventType.DEVICE_OFFLINE, onDeviceOffline);
      aerationSocketService.off(WsEventType.DEVICE_INFO, onDeviceInfo);
      aerationSocketService.off(WsEventType.UPDATE_THRESHOLD, onUpdateThreshold);
    };
  }, [token, refreshDevices, applyDeviceConfig]);

  return (
    <SocketContext.Provider
      value={{
        latestReadings,
        onlineDevices,
        offlineDevices,
        thresholds,
        devices,
        devicesLoading,
        devicesLoaded,
        devicesError,
        refreshDevices,
        applyDeviceConfig,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}
import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import { useToast } from "@/core/components/ui/toast";
import { getErrorMessage } from "@/core/utils/errors";
import BlowerCard from "@/features/aeration/components/blower-card";
import { DEFAULT_THRESHOLD_PSI } from "@/features/aeration/constants/aeration.constants";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import {
  deleteAerationDeviceService,
  updateAerationConfigService,
} from "@/features/aeration/services/aeration.service";
import type {
  UpdateAerationPayload,
} from "@/features/aeration/types/aeration";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";

interface BlowerDisplay {
  blowerId: string;
  name: string;
  blowerConfigId: string;
  psi: number | null;
  isOnline: boolean;
  isAlert?: boolean;
  lastReadingTime?: string | number | null;
  threshold: number;
  firmwareVersion?: string | null;
  wifiRssi?: number | null;
  uptimeMs?: number | null;
  saveIntervalSeconds?: number;
  lastSaveAt?: string | null;
}

function BlowerCardSkeleton({ isFirst = false }: { isFirst?: boolean }) {
  return (
    <View
      className={`w-full py-5 ${
        isFirst ? "pt-2" : "border-t border-border/70 dark:border-border-dark/70"
      }`}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5">
          <Skeleton className="h-2.5 w-2.5 rounded-full" />
          <Skeleton className="h-4 w-32 rounded-md" />
        </View>
        <View className="flex-row items-center gap-3">
          <Skeleton className="h-3.5 w-14 rounded-md" />
          <Skeleton className="h-5 w-5 rounded-md" />
        </View>
      </View>

      <View className="mt-4 flex-row items-end gap-4">
        <View className="shrink-0">
          <Skeleton className="h-2.5 w-20 rounded-md" />
          <Skeleton className="mt-1.5 h-12 w-24 rounded-lg" />
          <Skeleton className="mt-1.5 h-2.5 w-16 rounded-md" />
        </View>
        <View className="min-w-0 flex-1">
          <Skeleton className="mb-1.5 h-2.5 w-20 rounded-md" />
          <Skeleton className="h-[76px] w-full rounded-lg" />
        </View>
      </View>

      <View className="mt-4 flex-row gap-4">
        {[0, 1, 2].map((index) => (
          <View key={index} className="flex-1">
            <Skeleton className="h-2.5 w-12 rounded-md" />
            <Skeleton className="mt-1.5 h-4 w-16 rounded-md" />
          </View>
        ))}
      </View>
    </View>
  );
}

export default function SensorsScreen() {
  const toast = useToast();
  const { token } = useSession();

  const {
    latestReadings,
    onlineDevices,
    thresholds,
    devices,
    devicesLoading,
    devicesError,
    refreshDevices,
    applyDeviceConfig,
  } = useSocket();

  const [hasLoaded, setHasLoaded] = useState(false);

  const loadDevices = useCallback(() => {
    return refreshDevices().finally(() => setHasLoaded(true));
  }, [refreshDevices]);

  useFocusEffect(
    useCallback(() => {
      void loadDevices().catch(() => {
        // The error is exposed through `devicesError` by the context.
      });
    }, [loadDevices]),
  );

  const [isRefreshing, setIsRefreshing] = useState(false);

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await refreshDevices();
    } finally {
      setIsRefreshing(false);
    }
  }

  const blowers: BlowerDisplay[] = useMemo(() => {
    const deviceList = Array.isArray(devices) ? devices : [];
    const seen = new Set<string>();
    return deviceList
      .filter((d) => d.isActive && d.blowerConfig)
      .filter((d) => {
        if (seen.has(d.blowerConfig.blowerId)) return false;
        seen.add(d.blowerConfig.blowerId);
        return true;
      })
      .map((d) => {
        const reading = latestReadings.get(d.blowerConfig.blowerId);
        const isOnline =
          onlineDevices.has(d.blowerConfig.blowerId) || reading !== undefined;
        return {
          blowerId: d.blowerConfig.blowerId,
          name: d.blowerConfig.name ?? d.blowerConfig.blowerId,
          blowerConfigId: d.blowerConfigId,
          psi: reading?.psi ?? null,
          isOnline,
          isAlert: reading?.isAlert,
          lastReadingTime: reading?.deviceTime ?? reading?.receivedAt ?? null,
          threshold:
            thresholds.get(d.blowerConfig.blowerId) ??
            d.blowerConfig.currentThreshold ??
            DEFAULT_THRESHOLD_PSI,
          firmwareVersion: d.blowerConfig.firmwareVersion ?? null,
          wifiRssi: d.blowerConfig.wifiRssi ?? null,
          uptimeMs: d.blowerConfig.uptimeMs ?? null,
          saveIntervalSeconds: d.blowerConfig.saveIntervalSeconds,
          lastSaveAt: d.blowerConfig.lastSaveAt ?? null,
        };
      });
  }, [devices, latestReadings, onlineDevices, thresholds]);

  const handleSaveConfig = useCallback(
    async (blowerId: string, updates: UpdateAerationPayload) => {
      if (!token) return;

      try {
        const savedConfig = await updateAerationConfigService(blowerId, updates);
        applyDeviceConfig(blowerId, savedConfig);
      } catch (error) {
        toast.show({
          message: getErrorMessage(error, "No se pudo guardar la configuración."),
          type: "error",
        });
      }
    },
    [token, applyDeviceConfig, toast],
  );

  const handleSetThreshold = useCallback(
    async (blowerId: string, currentThreshold: number) => {
      await handleSaveConfig(blowerId, { currentThreshold });
    },
    [handleSaveConfig],
  );

  const handleDelete = useCallback(
    async (blowerId: string) => {
      if (!token) return;
      try {
        await deleteAerationDeviceService(blowerId);
        await refreshDevices();
        toast.show({ message: "Dispositivo eliminado.", type: "success" });
      } catch (error) {
        toast.show({
          message: getErrorMessage(error, "No se pudo eliminar el dispositivo."),
          type: "error",
        });
      }
    },
    [token, refreshDevices, toast],
  );

  const showSkeleton = !hasLoaded || (devicesLoading && blowers.length === 0);

  return (
    <ScreenLayout
      title="Sensores"
      isScrollable={true}
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      {showSkeleton ? (
        <View>
          <BlowerCardSkeleton isFirst />
          <BlowerCardSkeleton />
        </View>
      ) : blowers.length === 0 && devicesError ? (
        <EmptyState
          icon="wifi-off"
          title="No se pudieron cargar los dispositivos"
          description={devicesError}
          actionLabel="Reintentar"
          onAction={() => refreshDevices()}
        />
      ) : blowers.length === 0 ? (
        <EmptyState
          icon="thermometer"
          title="No hay blowers registrados"
          description="Agrega un dispositivo para comenzar."
        />
      ) : (
        blowers.map((b, i) => (
          <BlowerCard
            key={b.blowerId || i}
            blowerId={b.blowerId}
            blowerConfigId={b.blowerConfigId}
            name={b.name}
            psi={b.psi}
            isOnline={b.isOnline}
            isAlert={b.isAlert}
            lastReadingTime={b.lastReadingTime}
            threshold={b.threshold}
            firmwareVersion={b.firmwareVersion}
            wifiRssi={b.wifiRssi}
            uptimeMs={b.uptimeMs}
            saveIntervalSeconds={b.saveIntervalSeconds}
            lastSaveAt={b.lastSaveAt}
            isFirst={i === 0}
            onSetThreshold={handleSetThreshold}
            onSaveConfig={handleSaveConfig}
            onDelete={handleDelete}
          />
        ))
      )}
    </ScreenLayout>
  );
}
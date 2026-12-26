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
  getAerationReadingsChartService,
  updateAerationConfigService,
} from "@/features/aeration/services/aeration.service";
import type {
  AerationChartReading,
  UpdateAerationPayload,
} from "@/features/aeration/types/aeration";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { subscriptionKeys } from "@/features/subscriptions/hooks/use-subscription";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();
  const { token } = useSession();

  const {
    latestReadings,
    onlineDevices,
    thresholds,
    devices,
    devicesLoading,
    devicesLoaded,
    devicesError,
    refreshDevices,
    applyDeviceConfig,
  } = useSocket();

  // Una sola consulta cacheada para las gráficas de hoy de todos los sopladores (evita N+1).
  const chartQuery = useQuery({
    queryKey: ["aeration", "readings-chart", "today"],
    queryFn: () => getAerationReadingsChartService("today"),
    enabled: !!token && devices.length > 0,
    staleTime: 60_000,
  });

  const chartReadingsByDevice = useMemo(() => {
    const byConfigId = new Map<string, AerationChartReading[]>();
    const byBlowerId = new Map<string, AerationChartReading[]>();
    for (const reading of chartQuery.data ?? []) {
      if (reading.blowerConfigId) {
        const list = byConfigId.get(reading.blowerConfigId);
        if (list) {
          list.push(reading);
        } else {
          byConfigId.set(reading.blowerConfigId, [reading]);
        }
      }
      if (reading.blowerId) {
        const list = byBlowerId.get(reading.blowerId);
        if (list) {
          list.push(reading);
        } else {
          byBlowerId.set(reading.blowerId, [reading]);
        }
      }
    }
    return { byConfigId, byBlowerId };
  }, [chartQuery.data]);

  const [isRefreshing, setIsRefreshing] = useState(false);

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshDevices(), chartQuery.refetch()]);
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
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
        if (updates.name !== undefined) {
          toast.show({ message: "Nombre del soplador actualizado.", type: "success" });
        }
      } catch (error) {
        toast.show({
          message: getErrorMessage(error, "No se pudo guardar la configuración."),
          type: "error",
        });
      }
    },
    [token, applyDeviceConfig, queryClient, toast],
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
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
        void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
        toast.show({ message: "Dispositivo eliminado.", type: "success" });
      } catch (error) {
        toast.show({
          message: getErrorMessage(error, "No se pudo eliminar el dispositivo."),
          type: "error",
        });
      }
    },
    [token, refreshDevices, queryClient, toast],
  );

  const showSkeleton = !devicesLoaded || (devicesLoading && blowers.length === 0);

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
            chartReadings={
              chartReadingsByDevice.byConfigId.get(b.blowerConfigId) ??
              chartReadingsByDevice.byBlowerId.get(b.blowerId)
            }
            chartError={chartQuery.isError}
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
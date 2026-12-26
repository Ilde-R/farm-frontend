import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { DEFAULT_THRESHOLD_PSI } from "@/features/aeration/constants/aeration.constants";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import { getAerationIncidentsService } from "@/features/aeration/services/aeration.service";
import type { AerationReadingPeriod } from "@/features/aeration/types/aeration";
import ActivityChart, {
  type MovementChartMetric,
} from "@/features/dashboard/components/activity-chart";
import AerationAlertsChart from "@/features/dashboard/components/aeration-alerts-chart";
import { useDashboardSummary } from "@/features/dashboard/hooks/use-dashboard";
import type {
  DashboardPeriod,
  DashboardRecentMovement,
  DashboardSubscription,
} from "@/features/dashboard/types/dashboard";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string; subtitle: string }[] = [
  { value: "today", label: "Hoy", subtitle: "Hoy" },
  { value: "7d", label: "7 días", subtitle: "Últimos 7 días" },
  { value: "30d", label: "30 días", subtitle: "Últimos 30 días" },
  { value: "month", label: "Mes", subtitle: "Este mes" },
  { value: "year", label: "Año", subtitle: "Este año" },
];

function SurvivalRing({
  rate,
  color,
  trackColor,
}: {
  rate: number | null;
  color: string;
  trackColor: string;
}) {
  const size = 76;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = rate !== null ? Math.max(0, Math.min(100, rate)) : 0;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center"
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {rate !== null && clamped > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>

      <View className="absolute items-center justify-center px-1">
        <Text
          maxFontSizeMultiplier={1.08}
          numberOfLines={1}
          adjustsFontSizeToFit
          className="text-base font-bold tabular-nums text-text dark:text-text-dark"
        >
          {rate !== null ? `${Math.round(rate)}%` : "--"}
        </Text>
        <Text
          maxFontSizeMultiplier={1.05}
          numberOfLines={1}
          className="text-[9px] font-medium text-textTertiary dark:text-textTertiary-dark"
        >
          Superviv.
        </Text>
      </View>
    </View>
  );
}

function DashboardSkeleton() {
  return (
    <View className="gap-5 pt-1">
      <View className="flex-row gap-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-7 w-16 rounded-full" />
        ))}
      </View>

      <Skeleton className="h-44 w-full rounded-2xl" />

      <View className="gap-3 border-t border-border/60 pt-5 dark:border-border-dark/60">
        <Skeleton className="h-4 w-28 rounded-md" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </View>

      <View className="gap-3 border-t border-border/60 pt-5 dark:border-border-dark/60">
        <Skeleton className="h-4 w-36 rounded-md" />
        <View className="flex-row gap-3">
          <Skeleton className="h-14 flex-1 rounded-xl" />
          <Skeleton className="h-14 flex-1 rounded-xl" />
          <Skeleton className="h-14 flex-1 rounded-xl" />
        </View>
        <Skeleton className="h-28 w-full rounded-xl" />
      </View>
    </View>
  );
}

function getSubscriptionNotice(
  subscription: DashboardSubscription,
): { tone: "warning" | "danger"; message: string } | null {
  const { status, planName, daysRemaining, inGracePeriod } = subscription;
  const plan = planName ?? "Tu plan";

  if (status === "suspended" || status === "canceled") {
    return {
      tone: "danger",
      message: `${plan} está inactivo. Renueva tu suscripción para seguir registrando datos.`,
    };
  }

  if (status === "past_due" || inGracePeriod) {
    return {
      tone: "warning",
      message:
        daysRemaining > 0
          ? `${plan} en periodo de gracia · ${daysRemaining} ${daysRemaining === 1 ? "día restante" : "días restantes"}.`
          : `${plan} con pago pendiente.`,
    };
  }

  if ((status === "trialing" || status === "active") && daysRemaining <= 7) {
    return {
      tone: "warning",
      message: `${plan} vence en ${daysRemaining} ${daysRemaining === 1 ? "día" : "días"}.`,
    };
  }

  return null;
}

function formatRecentDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  const time = date.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (date.toDateString() === now.toDateString()) {
    return `Hoy · ${time}`;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return `Ayer · ${time}`;
  }

  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
  });
}

function getRecentMovementTitle(movement: DashboardRecentMovement): string {
  const src =
    movement.sourceTankNumber != null
      ? `T-${String(movement.sourceTankNumber).padStart(2, "0")}`
      : null;
  const dst =
    movement.destinationTankNumber != null
      ? `T-${String(movement.destinationTankNumber).padStart(2, "0")}`
      : null;

  switch (movement.movementType) {
    case "transfer":
      if (src && dst) return `${src} → ${dst}`;
      if (src) return `Traslado desde ${src}`;
      return "Traslado";
    case "sale":
      return src ? `Venta · ${src}` : "Venta";
    case "mortality":
      return src ? `Mortandad · ${src}` : "Mortandad";
  }
}

function formatDeltaDisplay(
  deltaPct: number | null | undefined,
  metric: MovementChartMetric,
  theme: ReturnType<typeof useTheme>,
): { text: string; color: string } | null {
  if (deltaPct == null || !Number.isFinite(deltaPct)) return null;
  if (Math.abs(deltaPct) < 0.05) {
    return { text: "0%", color: theme.textTertiary };
  }
  const isUp = deltaPct > 0;
  const arrow = isUp ? "↑" : "↓";
  const formatted = `${arrow} ${Math.abs(deltaPct).toFixed(1).replace(/\.0$/, "")}%`;

  if (metric === "mortality") {
    return {
      text: formatted,
      color: isUp ? theme.danger : theme.success,
    };
  }
  if (metric === "transfers") {
    return {
      text: formatted,
      color: theme.textSecondary,
    };
  }
  return {
    text: formatted,
    color: isUp ? theme.success : theme.textSecondary,
  };
}

function formatDurationShort(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 1) return "< 1 min";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${hours} h ${rem} min` : `${hours} h`;
}

export default function DashboardScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const router = useRouter();
  const toast = useToast();

  const [period, setPeriod] = useState<DashboardPeriod>("month");
  const [metricChoice, setMetricChoice] = useState<{
    period: DashboardPeriod;
    metric: MovementChartMetric;
  } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { summary, isLoading, isFetching, error, fetchSummary } =
    useDashboardSummary(period);
  const { latestReadings, onlineDevices, offlineDevices, thresholds, refreshDevices } =
    useSocket();

  const incidentPeriod: AerationReadingPeriod =
    period === "30d" ? "month" : period;
  const incidentsQuery = useQuery({
    queryKey: ["aeration", "incidents", "dashboard", incidentPeriod],
    queryFn: () =>
      getAerationIncidentsService({
        period: incidentPeriod,
        limit: 5,
      }),
    enabled: Boolean(summary && summary.aerations.totalBlowers > 0),
    staleTime: 60_000,
  });
  const incidentsSummary = incidentsQuery.data;

  const activePeriodMeta =
    PERIOD_OPTIONS.find((item) => item.value === period) ?? PERIOD_OPTIONS[3];

  // Fusiona los sensores del resumen con las lecturas vivas del WebSocket.
  const liveAeration = useMemo(() => {
    const blowers = (summary?.aerations.blowers ?? []).map((blower) => {
      const liveReading = latestReadings.get(blower.blowerId);
      const isOnline =
        onlineDevices.has(blower.blowerId) || liveReading !== undefined
          ? true
          : offlineDevices.has(blower.blowerId)
            ? false
            : blower.isOnline;
      const threshold =
        thresholds.get(blower.blowerId) ??
        blower.currentThreshold ??
        DEFAULT_THRESHOLD_PSI;
      const psi = liveReading?.psi ?? blower.lastReading?.psi ?? null;
      const isAlert =
        liveReading !== undefined
          ? (liveReading.isAlert ?? liveReading.psi <= threshold)
          : isOnline
            ? (blower.lastReading?.isAlert ?? blower.lastAlertState)
            : false;

      return {
        ...blower,
        isOnline,
        threshold,
        psi,
        isAlert,
        isLive: liveReading !== undefined,
      };
    });

    let onlineCount = 0;
    let activeAlertsCount = 0;
    for (const blower of blowers) {
      if (blower.isOnline) onlineCount += 1;
      if (blower.isAlert) activeAlertsCount += 1;
    }

    return {
      blowers,
      totalBlowers: blowers.length,
      onlineCount,
      offlineCount: blowers.length - onlineCount,
      activeAlertsCount,
      alertsLast24h: summary?.aerations.alertsLast24h ?? 0,
      referenceThreshold:
        blowers.length > 0
          ? Math.min(...blowers.map((b) => b.threshold))
          : null,
    };
  }, [summary, latestReadings, onlineDevices, offlineDevices, thresholds]);

  const defaultMetric: MovementChartMetric = useMemo(() => {
    if (!summary) return "sales";
    if (summary.movements.salesQuantity > 0) return "sales";
    if (summary.movements.mortalityQuantity > 0) return "mortality";
    if (summary.movements.transfersQuantity > 0) return "transfers";
    if (summary.movements.stockedQuantity > 0) return "stocked";
    return "sales";
  }, [summary]);

  const selectedMetric =
    metricChoice && metricChoice.period === period
      ? metricChoice.metric
      : defaultMetric;

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([
        fetchSummary(),
        refreshDevices(),
        incidentsQuery.refetch(),
      ]);
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo actualizar el inicio."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  const showInitialSkeleton = !summary && isLoading;
  const survivalRate = summary?.population.survivalRate ?? null;
  const survivalColor =
    survivalRate !== null && survivalRate < 60
      ? theme.danger
      : survivalRate !== null && survivalRate < 80
        ? theme.warning
        : theme.success;
  const subscriptionNotice = summary
    ? getSubscriptionNotice(summary.subscription)
    : null;

  const aerationDotColor =
    liveAeration.totalBlowers === 0
      ? theme.textTertiary
      : liveAeration.activeAlertsCount > 0
        ? theme.danger
        : liveAeration.offlineCount > 0
          ? theme.warning
          : theme.success;

  const aerationBadgeText =
    liveAeration.activeAlertsCount > 0
      ? `${liveAeration.activeAlertsCount} ${liveAeration.activeAlertsCount === 1 ? "alerta" : "alertas"}`
      : liveAeration.offlineCount > 0
        ? `${liveAeration.offlineCount} sin señal`
        : liveAeration.totalBlowers > 0
          ? "Todo normal"
          : null;

  const comparison = summary?.movements.comparison;

  const metricTabs: {
    key: MovementChartMetric;
    label: string;
    value: number;
    previousValue?: number;
    deltaPct?: number | null;
    extraMeta?: string;
    color: string;
  }[] = summary
    ? [
        {
          key: "sales",
          label: "Ventas",
          value: summary.movements.salesQuantity,
          previousValue: comparison?.previousSalesQuantity,
          deltaPct: comparison?.salesDeltaPct,
          color: theme.info,
        },
        {
          key: "mortality",
          label: "Mortandad",
          value: summary.movements.mortalityQuantity,
          previousValue: comparison?.previousMortalityQuantity,
          deltaPct: comparison?.mortalityDeltaPct,
          color: theme.danger,
        },
        {
          key: "transfers",
          label: "Traslados",
          value: summary.movements.transfersQuantity,
          previousValue: comparison?.previousTransfersQuantity,
          deltaPct: comparison?.transfersDeltaPct,
          color: theme.success,
        },
        {
          key: "stocked",
          label: "Siembras",
          value: summary.movements.stockedQuantity,
          previousValue: comparison?.previousStockedQuantity,
          deltaPct: comparison?.stockedDeltaPct,
          extraMeta:
            summary.movements.stockedBatchesCount > 0
              ? `${summary.movements.stockedBatchesCount} ${
                  summary.movements.stockedBatchesCount === 1
                    ? "lote"
                    : "lotes"
                }`
              : undefined,
          color: theme.primary,
        },
      ]
    : [];

  const activeMetricColor =
    selectedMetric === "sales"
      ? theme.info
      : selectedMetric === "mortality"
        ? theme.danger
        : selectedMetric === "transfers"
          ? theme.success
          : theme.primary;

  const headerRight =
    isFetching && summary && !isRefreshing ? (
      <Text className="text-xs font-medium text-textTertiary dark:text-textTertiary-dark">
        Actualizando…
      </Text>
    ) : undefined;

  return (
    <ScreenLayout
      title="Inicio"
      headerRight={headerRight}
      isScrollable={true}
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      {showInitialSkeleton ? (
        <DashboardSkeleton />
      ) : !summary && error ? (
        <EmptyState
          icon="wifi-off"
          title="No se pudo cargar el resumen"
          description={error}
          actionLabel="Reintentar"
          onAction={() => {
            void fetchSummary().catch(() => {});
          }}
        />
      ) : summary ? (
        <View className="pt-1">
          {summary.farmName ? (
            <Text
              numberOfLines={1}
              className="mb-2.5 text-xs font-medium text-textSecondary dark:text-textSecondary-dark"
            >
              {summary.farmName}
            </Text>
          ) : null}

          {/* ── Selector de periodo en una línea ── */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
            className="mb-4"
          >
            {PERIOD_OPTIONS.map((option) => {
              const isSelected = period === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  activeOpacity={0.75}
                  onPress={() => setPeriod(option.value)}
                  className={`rounded-full px-3.5 py-1.5 ${
                    isSelected
                      ? "bg-primary/12 dark:bg-primary-dark/15"
                      : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      isSelected
                        ? "font-semibold text-primary dark:text-primary-dark"
                        : "font-medium text-textSecondary dark:text-textSecondary-dark"
                    }`}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* ── Aviso discreto de suscripción (solo si requiere atención) ── */}
          {subscriptionNotice && (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.8}
              onPress={() => router.push("/(app)/subscription")}
              style={{
                borderColor:
                  subscriptionNotice.tone === "danger"
                    ? `${theme.danger}40`
                    : `${theme.warning}40`,
                backgroundColor:
                  subscriptionNotice.tone === "danger"
                    ? `${theme.danger}10`
                    : `${theme.warning}12`,
              }}
              className="mb-4 flex-row items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
            >
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={16}
                color={
                  subscriptionNotice.tone === "danger"
                    ? theme.danger
                    : theme.warning
                }
              />
              <Text className="flex-1 text-xs font-medium text-text dark:text-text-dark">
                {subscriptionNotice.message}
              </Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={16}
                color={theme.textTertiary}
              />
            </TouchableOpacity>
          )}

          {/* ── Error discreto si falló recarga con datos previos en caché ── */}
          {error && (
            <View className="mb-4 flex-row items-center justify-between rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 dark:border-danger-dark/30">
              <Text className="flex-1 text-xs text-danger dark:text-danger-dark">
                {error}
              </Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  void fetchSummary().catch(() => {});
                }}
              >
                <Text className="ml-2 text-xs font-semibold text-primary dark:text-primary-dark">
                  Reintentar
                </Text>
              </Pressable>
            </View>
          )}

          {/* ── Bloque 1: Hero de estado general de la granja ── */}
          <View
            style={{
              borderColor: isDark ? theme.border : "rgba(15, 23, 42, 0.05)",
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: isDark ? 0 : 0.05,
              shadowRadius: 10,
              elevation: isDark ? 0 : 2,
            }}
            className="mb-6 rounded-2xl border bg-backgroundElement p-4 dark:bg-backgroundElement-dark"
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                  Población activa
                </Text>
                <Text
                  maxFontSizeMultiplier={1.12}
                  className="mt-1 font-bold tracking-tight tabular-nums text-text dark:text-text-dark"
                  style={{ fontSize: 34, lineHeight: 38 }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {formatQuantity(summary.population.totalCurrentQuantity)}
                </Text>
                <Text className="mt-1 text-xs text-textTertiary dark:text-textTertiary-dark">
                  {summary.population.activeBatchesCount > 0
                    ? `${summary.population.activeBatchesCount} ${
                        summary.population.activeBatchesCount === 1
                          ? "lote activo"
                          : "lotes activos"
                      } · ${formatQuantity(summary.population.totalInitialQuantity)} iniciales`
                    : "Sin lotes activos"}
                </Text>
              </View>

              <SurvivalRing
                rate={survivalRate}
                color={survivalColor}
                trackColor={theme.backgroundSelected}
              />
            </View>

            {/* 3 métricas clave en el pie del hero */}
            <View className="mt-4 flex-row gap-3 border-t border-border/60 pt-3.5 dark:border-border-dark/60">
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => router.push("/(app)/(tabs)/tanks")}
                className="min-w-0 flex-1"
              >
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Ocupación
                </Text>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  className="mt-0.5 text-base font-bold tabular-nums text-text dark:text-text-dark"
                >
                  {Math.round(summary.tanks.occupancyRate)}%
                  <Text className="text-[11px] font-normal text-textTertiary dark:text-textTertiary-dark">
                    {" "}
                    ({summary.tanks.active}/{summary.tanks.total})
                  </Text>
                </Text>
                <View className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                  <View
                    style={{
                      width: `${Math.min(100, Math.max(0, summary.tanks.occupancyRate))}%`,
                      backgroundColor: theme.primary,
                    }}
                    className="h-full rounded-full"
                  />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => router.push("/(app)/(tabs)/tanks")}
                className="min-w-0 flex-1"
              >
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Libres
                </Text>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  className="mt-0.5 text-base font-bold tabular-nums text-text dark:text-text-dark"
                >
                  {summary.tanks.empty}
                  {summary.tanks.maintenance > 0 && (
                    <Text className="text-[11px] font-normal text-textTertiary dark:text-textTertiary-dark">
                      {" "}
                      · {summary.tanks.maintenance} mant.
                    </Text>
                  )}
                </Text>
                <View className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                  <View
                    style={{
                      width:
                        summary.tanks.total > 0
                          ? `${Math.round((summary.tanks.empty / summary.tanks.total) * 100)}%`
                          : "0%",
                      backgroundColor: theme.info,
                    }}
                    className="h-full rounded-full"
                  />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => router.push("/(app)/(tabs)/sensors")}
                className="min-w-0 flex-1"
              >
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Sensores
                </Text>
                <View className="mt-0.5 flex-row items-center gap-1.5">
                  <View
                    style={{ backgroundColor: aerationDotColor }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                  <Text
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    className="min-w-0 flex-1 text-base font-bold tabular-nums text-text dark:text-text-dark"
                  >
                    {liveAeration.onlineCount}
                    <Text className="text-[11px] font-normal text-textTertiary dark:text-textTertiary-dark">
                      /{liveAeration.totalBlowers}
                    </Text>
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  className="mt-1 text-[10px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {liveAeration.activeAlertsCount > 0
                    ? `${liveAeration.activeAlertsCount} en alerta`
                    : liveAeration.totalBlowers > 0
                      ? "en línea"
                      : "sin registrar"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Bloque 2: Tanques que requieren atención (solo si hay) ── */}
          {summary.tanks.lowSurvivalTanks.length > 0 && (
            <View className="mb-6 border-t border-border/60 pt-5 dark:border-border-dark/60">
              <View className="mb-2 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Text className="text-sm font-semibold text-text dark:text-text-dark">
                    Requieren atención
                  </Text>
                  <View
                    style={{ backgroundColor: `${theme.warning}20` }}
                    className="rounded-full px-2 py-0.5"
                  >
                    <Text
                      style={{ color: theme.warning }}
                      className="text-[11px] font-bold tabular-nums"
                    >
                      {summary.tanks.lowSurvivalCount}
                    </Text>
                  </View>
                </View>
                <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                  Superviv. &lt; 80%
                </Text>
              </View>

              {summary.tanks.lowSurvivalTanks.map((tank, index) => {
                const isCritical = tank.survivalRate < 60;
                const badgeColor = isCritical ? theme.danger : theme.warning;

                return (
                  <TouchableOpacity
                    key={tank.id}
                    accessibilityRole="button"
                    activeOpacity={0.75}
                    onPress={() =>
                      router.push({
                        pathname: "/tanks/[id]/edit",
                        params: { id: tank.id },
                      })
                    }
                    className={`flex-row items-center justify-between py-3 ${
                      index > 0
                        ? "border-t border-border/50 dark:border-border-dark/50"
                        : ""
                    }`}
                  >
                    <View className="min-w-0 flex-1 pr-3">
                      <Text className="text-sm font-semibold text-text dark:text-text-dark">
                        Tanque {String(tank.tankNumber).padStart(2, "0")}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark"
                      >
                        {formatQuantity(tank.totalMortality)}{" "}
                        {tank.totalMortality === 1 ? "baja" : "bajas"} ·{" "}
                        {formatQuantity(tank.currentQuantity)} org. ·{" "}
                        {tank.daysInCulture}{" "}
                        {tank.daysInCulture === 1 ? "día" : "días"}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5">
                      <Text
                        style={{ color: badgeColor }}
                        className="text-sm font-bold tabular-nums"
                      >
                        {tank.survivalRate}%
                      </Text>
                      <MaterialCommunityIcons
                        name="chevron-right"
                        size={18}
                        color={theme.textTertiary}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* ── Bloque 3: Aireación en vivo ── */}
          <View className="mb-6 border-t border-border/60 pt-5 dark:border-border-dark/60">
            <View className="mb-2 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-semibold text-text dark:text-text-dark">
                  Aireación
                </Text>
                {aerationBadgeText && (
                  <View
                    style={{ backgroundColor: `${aerationDotColor}18` }}
                    className="rounded-full px-2 py-0.5"
                  >
                    <Text
                      style={{ color: aerationDotColor }}
                      className="text-[11px] font-semibold"
                    >
                      {aerationBadgeText}
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.7}
                hitSlop={8}
                onPress={() => router.push("/(app)/(tabs)/sensors")}
                className="flex-row items-center gap-0.5"
              >
                <Text className="text-xs font-medium text-primary dark:text-primary-dark">
                  Ver sensores
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={15}
                  color={theme.primary}
                />
              </TouchableOpacity>
            </View>

            {liveAeration.blowers.length === 0 ? (
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.75}
                onPress={() => router.push("/aerations/add-aeration")}
                className="flex-row items-center justify-between py-3"
              >
                <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                  Aún no tienes sopladores registrados.
                </Text>
                <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                  Agregar
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                {liveAeration.blowers.map((blower, index) => {
                  const dotColor = !blower.isOnline
                    ? theme.textTertiary
                    : blower.isAlert
                      ? theme.danger
                      : theme.success;

                  return (
                    <TouchableOpacity
                      key={blower.id}
                      accessibilityRole="button"
                      activeOpacity={0.75}
                      onPress={() => router.push("/(app)/(tabs)/sensors")}
                      className={`flex-row items-center justify-between py-3 ${
                        index > 0
                          ? "border-t border-border/50 dark:border-border-dark/50"
                          : ""
                      }`}
                    >
                      <View className="min-w-0 flex-1 flex-row items-center gap-2.5 pr-3">
                        <View
                          style={{ backgroundColor: dotColor }}
                          className="h-2 w-2 rounded-full"
                        />
                        <View className="min-w-0 flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-sm font-medium text-text dark:text-text-dark"
                          >
                            {blower.name ?? blower.blowerId}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="mt-0.5 text-xs text-textTertiary dark:text-textTertiary-dark"
                          >
                            {blower.isOnline
                              ? `Umbral ${blower.threshold.toFixed(2)} PSI${
                                  blower.isAlert ? " · Alerta baja" : ""
                                }`
                              : blower.psi !== null
                                ? `Sin señal · últ. ${blower.psi.toFixed(2)} PSI`
                                : "Sin señal"}
                          </Text>
                        </View>
                      </View>

                      <Text
                        style={{
                          color: blower.isAlert
                            ? theme.danger
                            : blower.isOnline
                              ? theme.text
                              : theme.textTertiary,
                        }}
                        className="text-base font-bold tabular-nums"
                      >
                        {blower.psi !== null ? blower.psi.toFixed(2) : "--"}
                        <Text className="text-[11px] font-medium text-textTertiary dark:text-textTertiary-dark">
                          {" "}
                          PSI
                        </Text>
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {summary.aerations.alertsSeries &&
                summary.aerations.alertsSeries.length > 0 ? (
                  <AerationAlertsChart
                    period={period}
                    periodSubtitle={activePeriodMeta.subtitle}
                    alertsInPeriod={
                      summary.aerations.alertsInPeriod ??
                      liveAeration.alertsLast24h
                    }
                    series={summary.aerations.alertsSeries}
                    referenceThreshold={liveAeration.referenceThreshold}
                  />
                ) : liveAeration.alertsLast24h > 0 ? (
                  <Text className="mt-1 text-[11px] text-textTertiary dark:text-textTertiary-dark">
                    {liveAeration.alertsLast24h}{" "}
                    {liveAeration.alertsLast24h === 1
                      ? "alerta de presión"
                      : "alertas de presión"}{" "}
                    en las últimas 24 h
                  </Text>
                ) : null}

                {incidentsSummary && incidentsSummary.totalIncidents > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.72}
                    onPress={() => router.push("/(app)/(tabs)/sensors")}
                    className="mt-3 flex-row items-center justify-between border-t border-border/40 pt-2.5 dark:border-border-dark/40"
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-1.5 pr-2">
                      <View
                        style={{ backgroundColor: theme.danger }}
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                      />
                      <Text
                        numberOfLines={1}
                        className="text-xs text-textSecondary dark:text-textSecondary-dark"
                      >
                        <Text
                          style={{
                            color:
                              incidentsSummary.ongoingCount > 0
                                ? theme.danger
                                : theme.text,
                            fontVariant: ["tabular-nums"],
                          }}
                          className="font-semibold"
                        >
                          {incidentsSummary.totalIncidents}{" "}
                          {incidentsSummary.totalIncidents === 1
                            ? "incidente"
                            : "incidentes"}
                        </Text>
                        {" · "}
                        {formatDurationShort(
                          incidentsSummary.totalDurationMinutes,
                        )}
                        {incidentsSummary.ongoingCount > 0 ? " · En curso" : ""}
                      </Text>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={15}
                      color={theme.textTertiary}
                    />
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>

          {/* ── Bloque 4: Balance del periodo y gráfica ── */}
          <View className="mb-6 border-t border-border/60 pt-5 dark:border-border-dark/60">
            <View className="mb-3 flex-row items-baseline justify-between">
              <Text className="text-sm font-semibold text-text dark:text-text-dark">
                Resumen del periodo
              </Text>
              <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                {activePeriodMeta.subtitle}
              </Text>
            </View>

            {/* Selector interactivo 2×2 (Ventas / Mortandad / Traslados / Siembras) con comparativa */}
            <View className="mb-3 gap-2">
              {[metricTabs.slice(0, 2), metricTabs.slice(2, 4)].map(
                (row, rowIndex) => (
                  <View key={rowIndex} className="flex-row gap-2">
                    {row.map((item) => {
                      const isSelected =
                        selectedMetric === item.key && period !== "today";
                      const delta = formatDeltaDisplay(
                        item.deltaPct,
                        item.key,
                        theme,
                      );
                      const metaParts: string[] = [];
                      if (item.extraMeta) metaParts.push(item.extraMeta);
                      if (
                        typeof item.previousValue === "number" &&
                        item.previousValue > 0
                      ) {
                        metaParts.push(`Ant. ${formatQuantity(item.previousValue)}`);
                      }

                      return (
                        <TouchableOpacity
                          key={item.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          activeOpacity={0.75}
                          onPress={() =>
                            setMetricChoice({ period, metric: item.key })
                          }
                          style={{
                            borderColor: isSelected
                              ? item.color
                              : isDark
                                ? theme.border
                                : "rgba(15, 23, 42, 0.08)",
                            backgroundColor: theme.backgroundElement,
                          }}
                          className="min-w-0 flex-1 rounded-xl border px-3 py-2.5"
                        >
                          <View className="flex-row items-center justify-between gap-1.5">
                            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                              <View
                                style={{ backgroundColor: item.color }}
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                              />
                              <Text
                                maxFontSizeMultiplier={1.12}
                                numberOfLines={1}
                                className="min-w-0 flex-1 text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                              >
                                {item.label}
                              </Text>
                            </View>

                            {delta && (
                              <Text
                                maxFontSizeMultiplier={1.08}
                                numberOfLines={1}
                                style={{
                                  color: delta.color,
                                  fontVariant: ["tabular-nums"],
                                }}
                                className="shrink-0 text-[10px] font-semibold"
                              >
                                {delta.text}
                              </Text>
                            )}
                          </View>

                          <Text
                            maxFontSizeMultiplier={1.12}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.75}
                            style={{ fontVariant: ["tabular-nums"] }}
                            className="mt-1 text-base font-bold text-text dark:text-text-dark"
                          >
                            {formatQuantity(item.value)}
                          </Text>

                          {metaParts.length > 0 && (
                            <Text
                              maxFontSizeMultiplier={1.08}
                              numberOfLines={1}
                              className="mt-0.5 text-[10px] text-textTertiary dark:text-textTertiary-dark"
                            >
                              {metaParts.join(" · ")}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ),
              )}
            </View>

            <ActivityChart
              period={period}
              series={summary.movements.dailySeries}
              metric={selectedMetric}
              color={activeMetricColor}
              totals={{
                sales: summary.movements.salesQuantity,
                mortality: summary.movements.mortalityQuantity,
                transfers: summary.movements.transfersQuantity,
                stocked: summary.movements.stockedQuantity,
              }}
            />

            {/* Acceso a rendimiento histórico de cosechas y ranking por tanque */}
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.72}
              onPress={() => router.push("/(app)/analytics")}
              className="mt-3.5 flex-row items-center justify-between border-t border-border/50 pt-3 dark:border-border-dark/50"
            >
              <View className="min-w-0 flex-1 pr-2">
                <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                  Cosechas y rendimiento histórico
                </Text>
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className="mt-0.5 text-[11px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {summary.movements.harvestedBatchesCount}{" "}
                  {summary.movements.harvestedBatchesCount === 1
                    ? "lote cerrado en el periodo"
                    : "lotes cerrados en el periodo"}
                </Text>
              </View>
              <View className="shrink-0 flex-row items-center gap-0.5">
                <Text className="text-xs font-medium text-primary dark:text-primary-dark">
                  Ver ranking
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={15}
                  color={theme.primary}
                />
              </View>
            </TouchableOpacity>
          </View>

          {/* ── Bloque 5: Actividad reciente ── */}
          <View className="border-t border-border/60 pt-5 dark:border-border-dark/60">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-text dark:text-text-dark">
                Actividad reciente
              </Text>

              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.7}
                hitSlop={8}
                onPress={() => router.push("/(app)/movements")}
                className="flex-row items-center gap-0.5"
              >
                <Text className="text-xs font-medium text-primary dark:text-primary-dark">
                  Ver bitácora
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={15}
                  color={theme.primary}
                />
              </TouchableOpacity>
            </View>

            {summary.movements.recent.length === 0 ? (
              <View className="items-center py-7">
                <MaterialCommunityIcons
                  name="calendar-blank-outline"
                  size={22}
                  color={theme.textTertiary}
                />
                <Text className="mt-1.5 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  Sin movimientos registrados en este periodo.
                </Text>
              </View>
            ) : (
              summary.movements.recent.map((movement, index) => {
                const isTransfer = movement.movementType === "transfer";
                const isSale = movement.movementType === "sale";

                const iconColor = isTransfer
                  ? theme.success
                  : isSale
                    ? theme.info
                    : theme.danger;

                const iconName = isTransfer
                  ? "swap-horizontal"
                  : isSale
                    ? "cart-outline"
                    : "alert-circle-outline";

                const metaParts: string[] = [];
                if (movement.notes?.trim()) {
                  metaParts.push(movement.notes.trim());
                }
                const formattedDate = formatRecentDate(movement.movementDate);
                if (formattedDate) {
                  metaParts.push(formattedDate);
                }

                return (
                  <View
                    key={movement.id}
                    className={`flex-row items-center py-3.5 ${
                      index > 0
                        ? "border-t border-border/50 dark:border-border-dark/50"
                        : ""
                    }`}
                  >
                    <View
                      style={{ backgroundColor: `${iconColor}14` }}
                      className="mr-3 h-8 w-8 items-center justify-center rounded-full"
                    >
                      <MaterialCommunityIcons
                        name={iconName}
                        size={15}
                        color={iconColor}
                      />
                    </View>

                    <View className="min-w-0 flex-1 pr-3">
                      <Text
                        numberOfLines={1}
                        className="text-sm font-medium text-text dark:text-text-dark"
                      >
                        {getRecentMovementTitle(movement)}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="mt-0.5 text-xs text-textTertiary dark:text-textTertiary-dark"
                      >
                        {metaParts.join(" · ")}
                      </Text>
                    </View>

                    <Text className="text-sm font-semibold tabular-nums text-text dark:text-text-dark">
                      {formatQuantity(movement.quantity)}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </View>
      ) : null}
    </ScreenLayout>
  );
}

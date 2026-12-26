import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { useBatchAnalytics } from "@/features/batches/hooks/use-batches";
import type { BatchAnalyticsPeriod } from "@/features/batches/types/batch";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { TouchableOpacity, View } from "react-native";

const PERIOD_OPTIONS: {
  value: BatchAnalyticsPeriod;
  label: string;
  subtitle: string;
}[] = [
  { value: "month", label: "Este mes", subtitle: "Mes actual" },
  { value: "year", label: "Este año", subtitle: "Año en curso" },
  { value: "all", label: "Histórico", subtitle: "Todos los ciclos" },
];

function AnalyticsSkeleton() {
  return (
    <View className="gap-5 pt-2">
      <Skeleton className="h-9 w-full rounded-lg" />
      <Skeleton className="h-24 w-48 rounded-xl" />
      <View className="flex-row gap-3">
        <Skeleton className="h-14 flex-1 rounded-xl" />
        <Skeleton className="h-14 flex-1 rounded-xl" />
        <Skeleton className="h-14 flex-1 rounded-xl" />
      </View>
      <View className="gap-3 border-t border-border/60 pt-5 dark:border-border-dark/60">
        <Skeleton className="h-4 w-44 rounded-md" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </View>
    </View>
  );
}

export default function BatchAnalyticsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();

  const [period, setPeriod] = useState<BatchAnalyticsPeriod>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { analytics, isLoading, isFetching, error, fetchAnalytics } =
    useBatchAnalytics(period);

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await fetchAnalytics();
    } catch (err) {
      toast.show({
        message: getErrorMessage(
          err,
          "No se pudo actualizar el rendimiento histórico.",
        ),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  const activePeriodMeta =
    PERIOD_OPTIONS.find((item) => item.value === period) ?? PERIOD_OPTIONS[2];

  const primarySurvival =
    analytics?.weightedSurvivalRate ?? analytics?.avgSurvivalRate ?? null;
  const survivalColor =
    primarySurvival !== null && primarySurvival < 60
      ? theme.danger
      : primarySurvival !== null && primarySurvival < 80
        ? theme.warning
        : theme.success;

  const headerRight =
    isFetching && analytics && !isRefreshing ? (
      <Text className="text-xs font-medium text-textTertiary dark:text-textTertiary-dark">
        Actualizando…
      </Text>
    ) : undefined;

  return (
    <ScreenLayout
      title="Rendimiento"
      headerRight={headerRight}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-8 pt-1">
        {/* Selector de periodo minimalista */}
        <View className="mb-5 flex-row border-b border-border/60 dark:border-border-dark/60">
          {PERIOD_OPTIONS.map((option) => {
            const isSelected = period === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.7}
                onPress={() => setPeriod(option.value)}
                style={{
                  borderBottomWidth: 2,
                  borderBottomColor: isSelected ? theme.primary : "transparent",
                }}
                className="flex-1 items-center pb-2.5 pt-1"
              >
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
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
        </View>

        {!analytics && isLoading ? (
          <AnalyticsSkeleton />
        ) : !analytics && error ? (
          <EmptyState
            icon="wifi-off"
            title="No se pudo cargar el rendimiento"
            description={error}
            actionLabel="Reintentar"
            onAction={() => void fetchAnalytics().catch(() => {})}
          />
        ) : analytics ? (
          <View>
            {/* ── Bloque 1: Hero abierto de ciclos cosechados ── */}
            <View className="pb-5">
              <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                Supervivencia en cosechas · {activePeriodMeta.subtitle}
              </Text>

              {primarySurvival !== null ? (
                <View className="mt-1.5 flex-row items-baseline gap-2.5">
                  <Text
                    maxFontSizeMultiplier={1.1}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{
                      color: survivalColor,
                      fontSize: 40,
                      lineHeight: 44,
                      fontVariant: ["tabular-nums"],
                    }}
                    className="font-bold tracking-tight"
                  >
                    {primarySurvival.toFixed(1).replace(/\.0$/, "")}%
                  </Text>
                  <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                    ponderada
                    {analytics.avgSurvivalRate !== null &&
                    Math.abs(analytics.avgSurvivalRate - primarySurvival) >= 0.5
                      ? ` · simple ${analytics.avgSurvivalRate.toFixed(1).replace(/\.0$/, "")}%`
                      : ""}
                  </Text>
                </View>
              ) : (
                <Text className="mt-2 text-lg font-semibold text-textSecondary dark:text-textSecondary-dark">
                  Sin ciclos cerrados aún
                </Text>
              )}

              <Text className="mt-1 text-xs text-textTertiary dark:text-textTertiary-dark">
                {analytics.harvestedBatchesCount}{" "}
                {analytics.harvestedBatchesCount === 1
                  ? "lote cosechado"
                  : "lotes cosechados"}
                {" · "}
                {analytics.activeBatchesCount}{" "}
                {analytics.activeBatchesCount === 1
                  ? "activo ahora"
                  : "activos ahora"}
              </Text>

              {/* 3 KPIs abiertos */}
              <View className="mt-5 flex-row gap-3 border-t border-border/60 pt-4 dark:border-border-dark/60">
                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.1}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Total vendido
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="mt-0.5 text-base font-bold text-text dark:text-text-dark"
                  >
                    {formatQuantity(analytics.totalSoldHistorical)}
                  </Text>
                  <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                    organismos
                  </Text>
                </View>

                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.1}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Mortandad
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{
                      color:
                        analytics.totalMortalityHistorical > 0
                          ? theme.danger
                          : theme.text,
                      fontVariant: ["tabular-nums"],
                    }}
                    className="mt-0.5 text-base font-bold"
                  >
                    {formatQuantity(analytics.totalMortalityHistorical)}
                  </Text>
                  <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                    organismos
                  </Text>
                </View>

                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.1}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Cultivo prom.
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="mt-0.5 text-base font-bold text-text dark:text-text-dark"
                  >
                    {analytics.avgDaysInCulture !== null
                      ? `${Math.round(analytics.avgDaysInCulture)} d`
                      : "--"}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
                  >
                    {analytics.minDaysInCulture !== null &&
                    analytics.maxDaysInCulture !== null
                      ? `${analytics.minDaysInCulture}–${analytics.maxDaysInCulture} días`
                      : "sin cosechas"}
                  </Text>
                </View>
              </View>
            </View>

            {/* ── Bloque 2: Ranking de mortandad por tanque ── */}
            <View className="border-t border-border/60 pt-5 dark:border-border-dark/60">
              <View className="mb-3 flex-row items-baseline justify-between gap-2">
                <Text className="text-sm font-semibold text-text dark:text-text-dark">
                  Mortandad por tanque
                </Text>
                <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                  Mayor a menor
                </Text>
              </View>

              {analytics.tankMortalityRanking.length === 0 ? (
                <View className="items-center py-8">
                  <MaterialCommunityIcons
                    name="chart-bar"
                    size={22}
                    color={theme.textTertiary}
                  />
                  <Text className="mt-2 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                    Sin ciclos registrados en este periodo para comparar tanques.
                  </Text>
                </View>
              ) : (
                analytics.tankMortalityRanking.map((item, index) => {
                  const clampedMortality = Math.min(
                    100,
                    Math.max(0, item.mortalityRate),
                  );
                  const barColor =
                    clampedMortality >= 20
                      ? theme.danger
                      : clampedMortality >= 10
                        ? theme.warning
                        : theme.success;

                  return (
                    <TouchableOpacity
                      key={item.tankId}
                      accessibilityRole="button"
                      activeOpacity={0.72}
                      onPress={() =>
                        router.push({
                          pathname: "/tanks/[id]/edit",
                          params: { id: item.tankId },
                        })
                      }
                      className={`py-3.5 ${
                        index > 0
                          ? "border-t border-border/50 dark:border-border-dark/50"
                          : ""
                      }`}
                    >
                      <View className="flex-row items-center justify-between gap-3">
                        <View className="min-w-0 flex-1 flex-row items-baseline gap-2.5">
                          <Text
                            maxFontSizeMultiplier={1.15}
                            style={{ fontVariant: ["tabular-nums"] }}
                            className="shrink-0 text-base font-bold text-primary dark:text-primary-dark"
                          >
                            {String(item.tankNumber).padStart(2, "0")}
                          </Text>
                          <View className="min-w-0 flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-xs font-medium text-text dark:text-text-dark"
                            >
                              {formatQuantity(item.totalMortality)} bajas de{" "}
                              {formatQuantity(item.totalAccountedIn)}
                            </Text>
                            <Text className="mt-0.5 text-[11px] text-textTertiary dark:text-textTertiary-dark">
                              {item.batchesCount}{" "}
                              {item.batchesCount === 1 ? "ciclo" : "ciclos"} ·{" "}
                              {Math.round(item.survivalRate)}% supervivencia
                            </Text>
                          </View>
                        </View>

                        <View className="shrink-0 flex-row items-center gap-1">
                          <Text
                            maxFontSizeMultiplier={1.12}
                            style={{
                              color:
                                clampedMortality > 0
                                  ? barColor
                                  : theme.textSecondary,
                              fontVariant: ["tabular-nums"],
                            }}
                            className="text-sm font-bold"
                          >
                            {clampedMortality.toFixed(1).replace(/\.0$/, "")}%
                          </Text>
                          <MaterialCommunityIcons
                            name="chevron-right"
                            size={16}
                            color={theme.textTertiary}
                          />
                        </View>
                      </View>

                      {/* Barra fina proporcional a la tasa de mortandad */}
                      <View className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                        {clampedMortality > 0 && (
                          <View
                            style={{
                              width: `${Math.max(3, clampedMortality)}%`,
                              backgroundColor: barColor,
                            }}
                            className="h-full rounded-full"
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </View>
        ) : null}
      </View>
    </ScreenLayout>
  );
}

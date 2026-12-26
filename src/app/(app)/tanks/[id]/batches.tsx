import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatDate, formatQuantity } from "@/core/utils/format";
import { useHarvestBatch, useTankBatches } from "@/features/batches/hooks/use-batches";
import { Batch, BatchStatus } from "@/features/batches/types/batch";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { memo, useCallback, useState } from "react";
import { Alert, Pressable, View } from "react-native";

const BATCH_METER_SEGMENTS = 18;

function getDaysInCulture(stockingDate: string, endDate?: string | null) {
  const start = new Date(stockingDate).getTime();
  const end = endDate ? new Date(endDate).getTime() : Date.now();

  if (Number.isNaN(start) || Number.isNaN(end)) return 0;

  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

function getBatchMeta(batch: Batch) {
  const days = getDaysInCulture(batch.stockingDate, batch.harvestedDate);
  const dayLabel = `${days} ${days === 1 ? "día" : "días"}`;

  if (batch.batchesStatus === BatchStatus.ACTIVE) {
    return `${dayLabel} de cultivo`;
  }

  return batch.harvestedDate
    ? `Cosechado el ${formatDate(batch.harvestedDate)} · ${dayLabel}`
    : "Cosechado";
}

interface BatchRowProps {
  batch: Batch;
  isFirst: boolean;
  harvestingId: string | null;
  onOpenReport: (batch: Batch) => void;
  onHarvest: (batch: Batch) => void;
}

const BatchRow = memo(function BatchRow({
  batch,
  isFirst,
  harvestingId,
  onOpenReport,
  onHarvest,
}: BatchRowProps) {
  const theme = useTheme();
  const isActive = batch.batchesStatus === BatchStatus.ACTIVE;
  const statusLabel = isActive ? "Activo" : "Cosechado";
  const statusColor = isActive ? theme.success : theme.textTertiary;

  const survivalRate =
    typeof batch.survivalRate === "number" && Number.isFinite(batch.survivalRate)
      ? Math.min(100, Math.max(0, Math.round(batch.survivalRate)))
      : null;

  const filledCount =
    survivalRate != null
      ? Math.round((survivalRate / 100) * BATCH_METER_SEGMENTS)
      : 0;
  const meterColor =
    survivalRate != null && survivalRate < 60
      ? theme.danger
      : survivalRate != null && survivalRate < 80
        ? theme.warning
        : theme.success;

  return (
    <View
      className={`py-4 ${
        isFirst ? "" : "border-t border-border/60 dark:border-border-dark/60"
      }`}
    >
      {/* Contenido tocable para abrir el reporte completo del lote */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver reporte del lote del ${formatDate(batch.stockingDate)}`}
        onPress={() => onOpenReport(batch)}
        className="active:opacity-75"
      >
        {/* Fila superior: fecha de siembra + estado minimalista */}
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="text-sm font-semibold text-text dark:text-text-dark"
            >
              Siembra · {formatDate(batch.stockingDate)}
            </Text>
            <Text
              numberOfLines={1}
              className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark"
            >
              {getBatchMeta(batch)}
            </Text>
          </View>

          <View className="flex-row items-center gap-1 pt-0.5">
            <View
              style={{ backgroundColor: statusColor }}
              className="h-1.5 w-1.5 rounded-full"
            />
            <Text
              style={{ color: statusColor }}
              className="text-xs font-semibold"
            >
              {statusLabel}
            </Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={16}
              color={theme.textTertiary}
            />
          </View>
        </View>

        {/* Métricas inline sin cajas anidadas */}
        <View className="mt-3.5 flex-row gap-6">
          <View>
            <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
              Inicial
            </Text>
            <Text className="mt-0.5 text-lg font-bold tabular-nums text-text dark:text-text-dark">
              {formatQuantity(batch.initialQuantity)}
            </Text>
          </View>

          <View>
            <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
              Actual
            </Text>
            <Text className="mt-0.5 text-lg font-bold tabular-nums text-text dark:text-text-dark">
              {formatQuantity(batch.currentQuantity)}
            </Text>
          </View>

          {typeof batch.totalMortality === "number" && (
            <View>
              <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
                Bajas
              </Text>
              <Text className="mt-0.5 text-lg font-bold tabular-nums text-text dark:text-text-dark">
                {formatQuantity(batch.totalMortality)}
              </Text>
            </View>
          )}
        </View>

        {/* Barra segmentada de supervivencia */}
        {survivalRate != null && (
          <View className="mt-3">
            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                Supervivencia
              </Text>
              <Text
                style={{ color: survivalRate < 80 ? meterColor : theme.text }}
                className="text-[11px] font-semibold tabular-nums"
              >
                {survivalRate}%
              </Text>
            </View>
            <View className="flex-row items-center gap-[3px]">
              {Array.from({ length: BATCH_METER_SEGMENTS }, (_, index) => (
                <View
                  key={index}
                  style={{
                    height: 10,
                    borderRadius: 2,
                    backgroundColor:
                      index < filledCount ? meterColor : theme.backgroundSelected,
                  }}
                  className="flex-1"
                />
              ))}
            </View>
          </View>
        )}

        <View className="mt-2.5 flex-row items-center gap-0.5">
          <Text className="text-xs font-medium text-primary dark:text-primary-dark">
            Ver reporte del ciclo
          </Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={15}
            color={theme.primary}
          />
        </View>
      </Pressable>

      {isActive && (
        <Button
          title="Cosechar lote"
          variant="ghost"
          size="sm"
          loading={harvestingId === batch.id}
          disabled={harvestingId !== null}
          accessibilityLabel={`Cosechar lote del ${formatDate(batch.stockingDate)}`}
          onPress={() => onHarvest(batch)}
          className="mt-3.5 rounded-xl bg-primary/10 py-2.5 dark:bg-primary-dark/15"
          icon={
            harvestingId === batch.id ? undefined : (
              <MaterialCommunityIcons
                name="basket-check-outline"
                size={16}
                color={theme.primary}
              />
            )
          }
        />
      )}
    </View>
  );
});

export default function TankBatchesScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { tanks } = useTanks();
  const {
    batches,
    fetchBatches,
    isLoaded: hasLoaded,
    error: loadError,
  } = useTankBatches(id);
  const { mutateAsync: harvestBatch } = useHarvestBatch();
  const toast = useToast();
  const tank = tanks.find((item) => item.id === id);
  const [harvestingId, setHarvestingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await fetchBatches();
    } catch {
      // The error is exposed through `loadError` in the query state.
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleRetry() {
    void fetchBatches().catch(() => {
      // The error is exposed through `loadError` in the query state.
    });
  }

  const handleOpenReport = useCallback(
    (batch: Batch) => {
      router.push({
        pathname: "/batches/[batchId]/report",
        params: { batchId: batch.id },
      });
    },
    [router],
  );

  const handleHarvest = useCallback(
    (batch: Batch) => {
      Alert.alert(
        "Cosechar lote",
        "¿Confirmas que este lote se cosechó? Esta acción no se puede deshacer.",
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Cosechar",
            style: "destructive",
            onPress: async () => {
              setHarvestingId(batch.id);
              try {
                await harvestBatch(batch.id);
                router.push({
                  pathname: "/batches/[batchId]/report",
                  params: { batchId: batch.id, justHarvested: "1" },
                });
              } catch (error) {
                toast.show({
                  message: getErrorMessage(error, "No se pudo cosechar el lote."),
                  type: "error",
                });
              } finally {
                setHarvestingId(null);
              }
            },
          },
        ],
      );
    },
    [harvestBatch, router, toast],
  );

  const tankBatches = batches
    .filter((batch) => batch.tankId === id)
    .sort((first, second) => {
      const firstRank = first.batchesStatus === BatchStatus.ACTIVE ? 0 : 1;
      const secondRank = second.batchesStatus === BatchStatus.ACTIVE ? 0 : 1;

      if (firstRank !== secondRank) return firstRank - secondRank;

      return (
        new Date(second.stockingDate).getTime() -
        new Date(first.stockingDate).getTime()
      );
    });

  const activeCount = tankBatches.filter(
    (batch) => batch.batchesStatus === BatchStatus.ACTIVE,
  ).length;

  const showSkeletons = !hasLoaded;

  return (
    <ScreenLayout
      title={`Lotes${tank ? ` · T-${String(tank.tankNumber).padStart(2, "0")}` : ""}`}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-8">
        {showSkeletons && (
          <View>
            {[0, 1, 2].map((index) => (
              <View
                key={index}
                className={`py-4 ${
                  index > 0
                    ? "border-t border-border/60 dark:border-border-dark/60"
                    : ""
                }`}
              >
                <View className="flex-row items-start justify-between">
                  <View>
                    <Skeleton className="h-4 w-36 rounded-md" />
                    <Skeleton className="mt-1.5 h-3 w-24 rounded-md" />
                  </View>
                  <Skeleton className="h-3.5 w-16 rounded-md" />
                </View>
                <View className="mt-4 flex-row gap-6">
                  <Skeleton className="h-8 w-20 rounded-md" />
                  <Skeleton className="h-8 w-20 rounded-md" />
                </View>
                <Skeleton className="mt-3 h-3 w-full rounded-md" />
              </View>
            ))}
          </View>
        )}

        {!showSkeletons && loadError && (
          <View className="mb-3 flex-row items-center rounded-xl border border-danger/30 bg-danger/5 px-3 py-2.5 dark:border-danger-dark/30">
            <Text className="flex-1 text-xs text-danger dark:text-danger-dark">
              {loadError}
            </Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={handleRetry}>
              <Text className="ml-2 text-xs font-semibold text-primary dark:text-primary-dark">
                Reintentar
              </Text>
            </Pressable>
          </View>
        )}

        {!showSkeletons && !loadError && tankBatches.length === 0 && (
          <EmptyState
            icon="clipboard-text-outline"
            title="Sin lotes registrados"
            description="Este tanque todavía no tiene lotes."
            actionLabel={id ? "Iniciar siembra" : undefined}
            onAction={
              id
                ? () =>
                    router.push({
                      pathname: "/tanks/[id]/edit",
                      params: { id, action: "sowing" },
                    })
                : undefined
            }
            className="mt-6"
          />
        )}

        {!showSkeletons && tankBatches.length > 0 && (
          <View className="mb-1 flex-row items-center justify-between border-b border-border/60 pb-2.5 dark:border-border-dark/60">
            <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
              {tankBatches.length} {tankBatches.length === 1 ? "lote" : "lotes"}
            </Text>
            {activeCount > 0 && (
              <Text className="text-xs font-semibold text-success dark:text-success-dark">
                {activeCount} activo{activeCount === 1 ? "" : "s"}
              </Text>
            )}
          </View>
        )}

        {!showSkeletons &&
          tankBatches.map((batch, index) => (
            <BatchRow
              key={batch.id}
              batch={batch}
              isFirst={index === 0}
              harvestingId={harvestingId}
              onOpenReport={handleOpenReport}
              onHarvest={handleHarvest}
            />
          ))}
      </View>
    </ScreenLayout>
  );
}

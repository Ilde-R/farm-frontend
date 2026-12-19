import Button from "@/core/components/ui/button";
import Card from "@/core/components/ui/card";
import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import StatusPill, { type StatusPillTone } from "@/core/components/ui/status-pill";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatDate, formatQuantity } from "@/core/utils/format";
import { useBatches, useHarvestBatch } from "@/features/batches/hooks/use-batches";
import { Batch, BatchStatus } from "@/features/batches/types/batch";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, memo, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

type StatusPresentation = {
  label: string;
  tone: StatusPillTone;
};

const BATCH_STATUS_PRESENTATION: Record<string, StatusPresentation> = {
  [BatchStatus.ACTIVE]: { label: "Activo", tone: "success" },
  [BatchStatus.HARVESTED]: { label: "Cosechado", tone: "neutral" },
};

const FALLBACK_STATUS: StatusPresentation = { label: "—", tone: "neutral" };

function getBatchStatusPresentation(
  status: Batch["batchesStatus"],
): StatusPresentation {
  return BATCH_STATUS_PRESENTATION[status] ?? FALLBACK_STATUS;
}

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
  harvestingId: string | null;
  onHarvest: (batch: Batch) => void;
}

const BatchRow = memo(function BatchRow({
  batch,
  harvestingId,
  onHarvest,
}: BatchRowProps) {
  const theme = useTheme();
  const status = getBatchStatusPresentation(batch.batchesStatus);
  const isActive = batch.batchesStatus === BatchStatus.ACTIVE;
  const survivalRate =
    batch.initialQuantity > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((batch.currentQuantity / batch.initialQuantity) * 100),
          ),
        )
      : null;

  return (
    <Card className="mb-2.5 p-3.5">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={13}
              color={theme.textTertiary}
            />
            <Text
              numberOfLines={1}
              className="flex-1 text-[11px] text-textSecondary dark:text-textSecondary-dark"
            >
              Sembrado el {formatDate(batch.stockingDate)}
            </Text>
          </View>

          <Text
            numberOfLines={1}
            className="mt-1 text-[11px] text-textSecondary dark:text-textSecondary-dark"
          >
            {getBatchMeta(batch)}
          </Text>
        </View>

        <StatusPill label={status.label} tone={status.tone} />
      </View>

      <View className="mt-2.5 flex-row rounded-lg bg-background p-2.5 dark:bg-background-dark">
        <View className="flex-1">
          <Text className="text-[9px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
            Inicial
          </Text>
          <Text className="mt-0.5 text-[15px] font-bold text-text dark:text-text-dark">
            {formatQuantity(batch.initialQuantity)}
          </Text>
        </View>

        <View className="mx-2.5 w-px bg-border dark:bg-border-dark" />

        <View className="flex-1">
          <Text className="text-[9px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
            Actual
          </Text>
          <Text className="mt-0.5 text-[15px] font-bold text-text dark:text-text-dark">
            {formatQuantity(batch.currentQuantity)}
          </Text>
        </View>
      </View>

      {survivalRate != null && (
        <View className="mt-2">
          <View className="mb-1 flex-row items-center justify-between">
            <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
              Supervivencia
            </Text>
            <Text className="text-[10px] font-semibold text-text dark:text-text-dark">
              {survivalRate}%
            </Text>
          </View>
          <View className="h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
            <View
              style={{
                width: `${survivalRate}%`,
                backgroundColor:
                  survivalRate >= 80 ? theme.success : theme.warning,
              }}
              className="h-full rounded-full"
            />
          </View>
        </View>
      )}

      {isActive && (
        <Button
          title="Cosechar"
          variant="ghost"
          size="sm"
          loading={harvestingId === batch.id}
          disabled={harvestingId !== null}
          accessibilityLabel={`Cosechar lote del ${formatDate(batch.stockingDate)}`}
          onPress={() => onHarvest(batch)}
          className="mt-2.5 bg-primary/10 py-1.5 dark:bg-primary-dark/10"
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
    </Card>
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
  } = useBatches();
  const { mutateAsync: harvestBatch } = useHarvestBatch();
  const toast = useToast();
  const tank = tanks.find((item) => item.id === id);
  const [harvestingId, setHarvestingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasFocusedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedRef.current) {
        hasFocusedRef.current = true;
        return;
      }
      void fetchBatches().catch(() => {
        // The error is exposed through `loadError` in the query state.
      });
    }, [fetchBatches]),
  );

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
                toast.show({ message: "Lote cosechado.", type: "success" });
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
    [harvestBatch, toast],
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
      title={`Lotes${tank ? ` · Tanque ${tank.tankNumber}` : ""}`}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-8">
        {showSkeletons && (
          <View>
            <Skeleton className="mb-2.5 h-3 w-24 rounded-md" />

            {[0, 1, 2].map((index) => (
              <View
                key={index}
                className="mb-2.5 rounded-2xl border border-border bg-backgroundElement p-3.5 dark:border-border-dark dark:bg-backgroundElement-dark"
              >
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1">
                    <Skeleton className="h-3 w-36 rounded-md" />
                    <Skeleton className="mt-1.5 h-3 w-24 rounded-md" />
                  </View>
                  <Skeleton className="h-6 w-16 rounded-full" />
                </View>

                <View className="mt-2.5 flex-row rounded-lg bg-background p-2.5 dark:bg-background-dark">
                  <View className="flex-1">
                    <Skeleton className="h-2.5 w-10 rounded-md" />
                    <Skeleton className="mt-1 h-4 w-20 rounded-md" />
                  </View>
                  <View className="mx-2.5 w-px bg-border dark:bg-border-dark" />
                  <View className="flex-1">
                    <Skeleton className="h-2.5 w-10 rounded-md" />
                    <Skeleton className="mt-1 h-4 w-20 rounded-md" />
                  </View>
                </View>

                <View className="mt-2">
                  <View className="mb-1 flex-row items-center justify-between">
                    <Skeleton className="h-2.5 w-16 rounded-md" />
                    <Skeleton className="h-2.5 w-8 rounded-md" />
                  </View>
                  <Skeleton className="h-1 w-full rounded-full" />
                </View>

                <Skeleton className="mt-2.5 h-8 w-full rounded-lg" />
              </View>
            ))}
          </View>
        )}

        {!showSkeletons && loadError && (
          <View className="mb-3 flex-row items-center rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 dark:border-danger-dark/30">
            <Text className="flex-1 text-[11px] text-danger dark:text-danger-dark">
              {loadError}
            </Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={handleRetry}>
              <Text className="ml-2 text-[11px] font-semibold text-primary dark:text-primary-dark">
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
            actionLabel={id ? "Sembrar lote" : undefined}
            onAction={
              id
                ? () =>
                    router.push({
                      pathname: "/tanks/[id]/edit",
                      params: { id },
                    })
                : undefined
            }
            className="mt-6"
          />
        )}

        {!showSkeletons && tankBatches.length > 0 && (
          <View className="mb-2.5 flex-row items-center justify-between">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
              {tankBatches.length} {tankBatches.length === 1 ? "lote" : "lotes"}
            </Text>
            {activeCount > 0 && (
              <Text className="text-[11px] font-medium text-success dark:text-success-dark">
                {activeCount} activo{activeCount === 1 ? "" : "s"}
              </Text>
            )}
          </View>
        )}

        {!showSkeletons &&
          tankBatches.map((batch) => (
            <BatchRow
              key={batch.id}
              batch={batch}
              harvestingId={harvestingId}
              onHarvest={handleHarvest}
            />
          ))}
      </View>
    </ScreenLayout>
  );
}

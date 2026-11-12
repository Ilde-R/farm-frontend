import Button from "@/core/components/ui/button";
import Card from "@/core/components/ui/card";
import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import StatusPill, { type StatusPillTone } from "@/core/components/ui/status-pill";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { useBatch } from "@/features/batches/contexts/BatchContext";
import { Batch, BatchStatus } from "@/features/batches/types/batch";
import { useTank } from "@/features/tanks/contexts/TankContext";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, memo, useState } from "react";
import { Alert, Text, View } from "react-native";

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

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-MX");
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

  return (
    <Card className="mb-3 p-4">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-[10px] font-semibold uppercase tracking-[1.5px] text-textSecondary dark:text-textSecondary-dark">
            Lote
          </Text>
          <View className="mt-1 flex-row items-center">
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={13}
              color={theme.textTertiary}
            />
            <Text className="ml-1 text-xs text-textSecondary dark:text-textSecondary-dark">
              Sembrado el {formatDate(batch.stockingDate)}
            </Text>
          </View>
        </View>

        <StatusPill label={status.label} tone={status.tone} />
      </View>

      <View className="mt-4 flex-row rounded-xl bg-background dark:bg-background-dark p-3">
        <View className="flex-1">
          <Text className="text-[10px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
            Inicial
          </Text>
          <Text className="mt-1 text-lg font-bold text-text dark:text-text-dark">
            {batch.initialQuantity}
          </Text>
        </View>
        <View className="mx-3 w-px bg-border dark:bg-border-dark" />
        <View className="flex-1">
          <Text className="text-[10px] font-semibold uppercase tracking-wide text-textTertiary dark:text-textTertiary-dark">
            Actual
          </Text>
          <Text className="mt-1 text-lg font-bold text-text dark:text-text-dark">
            {batch.currentQuantity}
          </Text>
        </View>
      </View>

      {batch.harvestedDate && (
        <View className="mt-3 flex-row items-center justify-between">
          <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
            Fecha de cosecha
          </Text>
          <Text className="text-xs font-medium text-text dark:text-text-dark">
            {formatDate(batch.harvestedDate)}
          </Text>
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
          className="mt-4 bg-primary/10 dark:bg-primary-dark/10"
          icon={
            harvestingId === batch.id ? undefined : (
              <MaterialCommunityIcons
                name="basket-check-outline"
                size={18}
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
  const { tanks } = useTank();
  const { batches, isLoading, fetchBatches, harvestBatch } = useBatch();
  const toast = useToast();
  const tank = tanks.find((item) => item.id === id);
  const [harvestingId, setHarvestingId] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(batches.length > 0);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadBatches = useCallback(() => {
    return fetchBatches()
      .catch((error) => {
        toast.show({
          message: getErrorMessage(error, "No se pudieron cargar los lotes."),
          type: "error",
        });
      })
      .finally(() => setHasLoaded(true));
  }, [fetchBatches, toast]);

  useFocusEffect(
    useCallback(() => {
      void loadBatches();
    }, [loadBatches]),
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadBatches();
    } finally {
      setIsRefreshing(false);
    }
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
    .sort(
      (first, second) =>
        new Date(second.stockingDate).getTime() -
        new Date(first.stockingDate).getTime(),
    );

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
          <View className="pt-1">
            <Skeleton className="mb-3 h-3 w-24 rounded-md" />
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="mb-3 h-44 w-full rounded-2xl" />
            ))}
          </View>
        )}

        {!showSkeletons && !isLoading && tankBatches.length === 0 && (
          <EmptyState
            icon="clipboard-text-outline"
            title="Sin lotes registrados"
            description="Este tanque todavía no tiene lotes."
            className="mt-8"
          />
        )}

        {!showSkeletons && tankBatches.length > 0 && (
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
              {tankBatches.length} {tankBatches.length === 1 ? "lote" : "lotes"}
            </Text>
            {activeCount > 0 && (
              <Text className="text-xs font-medium text-success dark:text-success-dark">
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

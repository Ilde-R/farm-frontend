import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import KeyboardModalSheet from "@/core/components/ui/keyboard-modal-sheet";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import {
  useCreateBatch,
  useHarvestBatch,
  useTankBatches,
} from "@/features/batches/hooks/use-batches";
import {
  getActiveBatchByTankId,
  getDefaultTankBatch,
  getTankBatches,
} from "@/features/batches/utils/batch.utils";
import BatchScopePicker from "@/features/tank-movements/components/batch-scope-picker";
import {
  useCreateTankMovementOutflows,
  useCreateTankMovementTransfer,
  useTankMovements,
} from "@/features/tank-movements/hooks/use-tank-movements";
import { MovementType, type TankMovement } from "@/features/tank-movements/types/tank-movement";
import {
  getBatchLabel,
  getMovementBatchForTank,
  getMovementBatchIdForTank,
} from "@/features/tank-movements/utils/movement-batch";
import DayPickerModal from "@/features/tanks/components/day-picker-modal";
import MovementForm from "@/features/tanks/components/movement-form";
import {
  TANK_STATUS_CONFIG,
  TANK_STATUS_LABELS,
} from "@/features/tanks/constants/tank.constants";
import {
  useDeleteTank,
  useTanks,
  useUpdateTank,
} from "@/features/tanks/hooks/use-tanks";
import { TankStatus } from "@/features/tanks/types/tank";
import { getDaysInCulture } from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";

const HERO_METER_SEGMENTS = 18;

function formatDayHeading(date: Date): string {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Hoy";
  if (date.toDateString() === yesterday.toDateString()) return "Ayer";

  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function HeroSegmentedMeter({
  percent,
  totalMortality,
  activeColor,
  inactiveColor,
  percentColor,
}: {
  percent: number;
  totalMortality?: number;
  activeColor: string;
  inactiveColor: string;
  percentColor: string;
}) {
  const filledCount = Math.round((percent / 100) * HERO_METER_SEGMENTS);

  return (
    <View>
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
          Supervivencia
          {typeof totalMortality === "number" && totalMortality > 0
            ? ` · ${totalMortality.toLocaleString("es-MX")} bajas`
            : ""}
        </Text>
        <Text
          style={{ color: percentColor }}
          className="text-xs font-semibold tabular-nums"
        >
          {percent}%
        </Text>
      </View>
      <View className="flex-row items-center gap-[3px]">
        {Array.from({ length: HERO_METER_SEGMENTS }, (_, index) => (
          <View
            key={index}
            style={{
              height: 11,
              borderRadius: 2.5,
              backgroundColor: index < filledCount ? activeColor : inactiveColor,
            }}
            className="flex-1"
          />
        ))}
      </View>
    </View>
  );
}

export default function EditTankScreen() {
  const { id, action } = useLocalSearchParams<{ id?: string; action?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const toast = useToast();
  const showToast = toast.show;

  const { tanks, fetchTanks, isLoading: isTanksLoading } = useTanks();
  const { mutateAsync: updateTank } = useUpdateTank();
  const { mutateAsync: deleteTank } = useDeleteTank();
  const { batches, fetchBatches, error: batchesError } = useTankBatches(id);
  const { mutateAsync: createBatch } = useCreateBatch();
  const { mutateAsync: harvestBatch } = useHarvestBatch();
  const {
    tankMovements,
    isLoading: isMovementLoading,
    fetchTankMovements,
    error: movementsError,
  } = useTankMovements(id);
  const { mutateAsync: createTankMovementTransfer } =
    useCreateTankMovementTransfer();
  const { mutateAsync: createTankMovementOutflows } =
    useCreateTankMovementOutflows();

  const currentTank = tanks.find((t) => t.id === id);

  useEffect(() => {
    if (batchesError) {
      showToast({ message: batchesError, type: "error" });
    }
  }, [batchesError, showToast]);

  useEffect(() => {
    if (movementsError) {
      showToast({ message: movementsError, type: "error" });
    }
  }, [movementsError, showToast]);

  const tankBatches = getTankBatches(batches, currentTank?.id ?? id);
  const activeTankBatch = useMemo(() => {
    if (!currentTank) return undefined;
    if (currentTank.activeBatch !== undefined) {
      return currentTank.activeBatch ?? undefined;
    }
    return getActiveBatchByTankId(batches).get(currentTank.id);
  }, [batches, currentTank]);
  const tankBatch = activeTankBatch ?? tankBatches[0];
  const stockingDate = tankBatch
    ? new Date(tankBatch.stockingDate).toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const daysInCulture = getDaysInCulture(tankBatch?.stockingDate);

  const survivalRate = useMemo(() => {
    const rate = activeTankBatch?.survivalRate;
    if (typeof rate === "number" && Number.isFinite(rate)) {
      return Math.min(100, Math.max(0, Math.round(rate)));
    }
    return null;
  }, [activeTankBatch]);

  const [overrideStatus, setOverrideStatus] = useState<TankStatus | null>(null);
  const status = overrideStatus ?? currentTank?.tankStatus ?? TankStatus.EMPTY;

  const [showMovementSheet, setShowMovementSheet] = useState(
    () => action === "sowing" && status === TankStatus.EMPTY,
  );
  const [showOptionsSheet, setShowOptionsSheet] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isHarvesting, setIsHarvesting] = useState(false);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [chosenBatch, setChosenBatch] = useState<{
    tankId: string;
    batchId: string | null;
  } | null>(null);
  const [showBatchPicker, setShowBatchPicker] = useState(false);
  const movementScrollRef = useRef<ScrollView>(null);

  const defaultBatch = useMemo(() => getDefaultTankBatch(batches, id), [batches, id]);
  const defaultBatchId = activeTankBatch?.id ?? defaultBatch?.id ?? null;
  const selectedBatchId =
    chosenBatch && chosenBatch.tankId === id
      ? chosenBatch.batchId
      : defaultBatchId;

  const statusConfig = TANK_STATUS_CONFIG[status] || { form: "daily", label: "Activo" };

  const movementsData = tankMovements?.tank.id === id ? tankMovements : null;
  const movementsById = new Map<string, TankMovement>();
  for (const group of movementsData?.incoming.fromTanks ?? []) {
    for (const movement of group.movements) movementsById.set(movement.id, movement);
  }
  for (const group of movementsData?.outgoing.toTanks ?? []) {
    for (const movement of group.movements) movementsById.set(movement.id, movement);
  }
  for (const group of movementsData?.outgoing.otherMovements ?? []) {
    for (const movement of group.movements) movementsById.set(movement.id, movement);
  }

  const allMovements = [...movementsById.values()];
  const scopeMovements = selectedBatchId
    ? allMovements.filter(
        (movement) =>
          getMovementBatchIdForTank(movement, id) === selectedBatchId,
      )
    : allMovements;

  const movementDates = [
    ...new Map(
      scopeMovements.map((movement) => {
        const date = new Date(movement.movementDate);
        return [date.toDateString(), date] as const;
      }),
    ).values(),
  ];

  const selectedBatch = selectedBatchId
    ? tankBatches.find((batch) => batch.id === selectedBatchId) ?? null
    : null;

  const isCustomBatchFilter =
    chosenBatch !== null &&
    chosenBatch.tankId === id &&
    chosenBatch.batchId !== defaultBatchId;
  const hasActiveFilter = selectedDate !== null || isCustomBatchFilter;

  function handleBatchSelect(batchId: string | null) {
    if (!id) return;
    setChosenBatch({ tankId: id, batchId });
    setSelectedDate(null);
    setShowBatchPicker(false);
  }

  const filteredMovements = useMemo(() => {
    const base = selectedDate
      ? scopeMovements.filter((movement) => {
          const movementDate = new Date(movement.movementDate);
          return (
            movementDate.getFullYear() === selectedDate.getFullYear() &&
            movementDate.getMonth() === selectedDate.getMonth() &&
            movementDate.getDate() === selectedDate.getDate()
          );
        })
      : scopeMovements;

    return [...base].sort(
      (first, second) =>
        new Date(second.movementDate).getTime() -
        new Date(first.movementDate).getTime(),
    );
  }, [scopeMovements, selectedDate]);

  const groupedMovements = useMemo(() => {
    const groups: { key: string; heading: string; items: TankMovement[] }[] = [];
    const byKey = new Map<string, { key: string; heading: string; items: TankMovement[] }>();

    for (const movement of filteredMovements) {
      const date = new Date(movement.movementDate);
      const key = date.toDateString();
      let group = byKey.get(key);
      if (!group) {
        group = { key, heading: formatDayHeading(date), items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(movement);
    }

    return groups;
  }, [filteredMovements]);

  function getMovementLabel(movement: TankMovement) {
    switch (movement.movementType) {
      case MovementType.TRANSFER:
        if (movement.sourceTankId === currentTank?.id && movement.destinationTank) {
          return `Salida a Tanque ${String(movement.destinationTank.tankNumber).padStart(2, "0")}`;
        }
        if (movement.sourceTank) {
          return `Ingreso de Tanque ${String(movement.sourceTank.tankNumber).padStart(2, "0")}`;
        }
        return movement.sourceTankId === currentTank?.id
          ? "Salida a otro tanque"
          : "Ingreso desde otro tanque";
      case MovementType.SALE:
        return "Venta";
      case MovementType.MORTALITY:
        return "Mortandad";
    }
  }

  function getMovementMeta(movement: TankMovement) {
    const parts: string[] = [];
    if (movement.notes?.trim()) {
      parts.push(movement.notes.trim());
    }
    if (selectedBatchId === null) {
      parts.push(getBatchLabel(getMovementBatchForTank(movement, id)));
    }
    parts.push(
      new Date(movement.movementDate).toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
    return parts.join(" · ");
  }

  async function applyStatusChange(nextStatus: TankStatus) {
    if (!id || !currentTank) return;

    const previousStatus = currentTank.tankStatus;
    setOverrideStatus(nextStatus);
    setIsSavingStatus(true);
    try {
      await updateTank({ tankId: id, data: { tankStatus: nextStatus } });
      setShowOptionsSheet(false);
      toast.show({ message: "Estado del tanque actualizado.", type: "success" });
    } catch (error) {
      setOverrideStatus(previousStatus);
      toast.show({
        message: getErrorMessage(error, "No se pudo actualizar el estado del tanque."),
        type: "error",
      });
    } finally {
      setIsSavingStatus(false);
    }
  }

  function requestStatusChange(nextStatus: TankStatus) {
    if (!id || !currentTank || nextStatus === status) return;

    if (status === TankStatus.ACTIVE && activeTankBatch) {
      Alert.alert(
        "Cambiar estado del tanque",
        `Este tanque tiene un lote activo (${activeTankBatch.currentQuantity.toLocaleString("es-MX")} org.). ¿Seguro que deseas cambiarlo a "${TANK_STATUS_LABELS[nextStatus]}"?`,
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Cambiar",
            style: "destructive",
            onPress: () => {
              void applyStatusChange(nextStatus);
            },
          },
        ],
      );
      return;
    }

    void applyStatusChange(nextStatus);
  }

  async function handleDeleteTank() {
    if (!id || !currentTank) {
      toast.show({ message: "No se encontraron los datos del tanque.", type: "error" });
      return;
    }

    setIsDeleting(true);
    try {
      await deleteTank(id);
      setShowOptionsSheet(false);
      toast.show({
        message: `El tanque ${currentTank.tankNumber} se eliminó correctamente.`,
        type: "success",
      });
      router.replace("/(app)/(tabs)/tanks");
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "Ocurrió un error al eliminar el tanque."),
        type: "error",
      });
    } finally {
      setIsDeleting(false);
    }
  }

  function confirmDeleteTank() {
    if (!currentTank) {
      toast.show({ message: "No se encontraron los datos del tanque.", type: "error" });
      return;
    }

    setShowOptionsSheet(false);
    Alert.alert(
      "Eliminar tanque",
      `¿Seguro que deseas eliminar el tanque ${currentTank.tankNumber}? Esta acción no se puede deshacer.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => {
            void handleDeleteTank();
          },
        },
      ],
    );
  }

  function confirmHarvestActiveBatch() {
    if (!activeTankBatch || isHarvesting) return;

    const remaining = activeTankBatch.currentQuantity;
    const message =
      remaining > 0
        ? `Aún hay ${remaining.toLocaleString("es-MX")} organismos registrados en este tanque. ¿Confirmas cerrar y cosechar el lote? Esta acción no se puede deshacer.`
        : "¿Confirmas cerrar este lote y ver el resumen de cosecha? Esta acción no se puede deshacer.";

    Alert.alert("Cerrar lote", message, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Cerrar lote",
        style: "destructive",
        onPress: async () => {
          setIsHarvesting(true);
          try {
            await harvestBatch(activeTankBatch.id);
            setOverrideStatus(null);
            router.push({
              pathname: "/batches/[batchId]/report",
              params: { batchId: activeTankBatch.id, justHarvested: "1" },
            });
          } catch (error) {
            toast.show({
              message: getErrorMessage(error, "No se pudo cerrar el lote."),
              type: "error",
            });
          } finally {
            setIsHarvesting(false);
          }
        },
      },
    ]);
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchTanks(), fetchBatches(), fetchTankMovements()]);
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudieron actualizar los datos."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  if (!currentTank) {
    return (
      <ScreenLayout title="Tanque" showBackButton isScrollable={false}>
        {isTanksLoading || tanks.length === 0 ? (
          <View className="mt-4 items-center gap-3">
            <Skeleton className="h-3.5 w-32 rounded-md" />
            <Skeleton className="h-11 w-40 rounded-lg" />
            <Skeleton className="h-3.5 w-48 rounded-md" />
            <Skeleton className="mt-2 h-3 w-full rounded-md" />
            <Skeleton className="mt-2 h-12 w-full rounded-2xl" />
          </View>
        ) : (
          <EmptyState
            icon="water-off"
            title="No se encontró el tanque"
            actionLabel="Volver a tanques"
            onAction={() => router.replace("/(app)/(tabs)/tanks")}
          />
        )}
      </ScreenLayout>
    );
  }

  const isActive = status === TankStatus.ACTIVE;
  const isMaintenance = status === TankStatus.MAINTENANCE;
  const canRegisterMovement = !isMaintenance;

  const statusColor = isActive
    ? theme.success
    : isMaintenance
      ? theme.warning
      : theme.textTertiary;

  const meterColor =
    survivalRate !== null && survivalRate < 60
      ? theme.danger
      : survivalRate !== null && survivalRate < 80
        ? theme.warning
        : theme.success;

  const headerRight = (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Abrir mapa de traslados"
        activeOpacity={0.75}
        onPress={() =>
          router.push({
            pathname: "/tanks/[id]/map",
            params: { id: String(currentTank.id) },
          })
        }
        className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
      >
        <MaterialCommunityIcons
          name="map-marker-path"
          size={18}
          color={theme.primary}
        />
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Opciones del tanque"
        activeOpacity={0.75}
        onPress={() => setShowOptionsSheet(true)}
        className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
      >
        <MaterialCommunityIcons
          name="dots-vertical"
          size={19}
          color={theme.textSecondary}
        />
      </TouchableOpacity>
    </>
  );

  return (
    <>
      <ScreenLayout
        title={`Tanque ${String(currentTank.tankNumber).padStart(2, "0")}`}
        headerRight={headerRight}
        showBackButton={true}
        isScrollable
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
      >
        <View className="pt-2">
          {/* ── Hero centrado full-width (sin caja) ── */}
          <View className="pb-6">
            {/* Estado minimalista + fecha de siembra centrados */}
            <View className="flex-row flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{ backgroundColor: statusColor }}
                  className="h-2 w-2 rounded-full"
                />
                <Text
                  style={{ color: statusColor }}
                  className="text-xs font-semibold"
                >
                  {statusConfig.label}
                </Text>
              </View>

              {isActive && stockingDate && (
                <>
                  <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                    ·
                  </Text>
                  <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                    Siembra {stockingDate}
                  </Text>
                </>
              )}
            </View>

            {/* Cifra principal centrada */}
            {isActive ? (
              <View key="hero-active" className="my-4 items-center">
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                  className="text-center font-bold tracking-tight text-text dark:text-text-dark"
                  style={{
                    fontSize: 44,
                    lineHeight: 48,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {activeTankBatch?.currentQuantity != null
                    ? activeTankBatch.currentQuantity.toLocaleString("es-MX")
                    : "--"}
                </Text>
                <Text className="mt-1 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  {daysInCulture != null
                    ? `organismos · ${daysInCulture} ${daysInCulture === 1 ? "día" : "días"} de cultivo`
                    : "organismos vivos"}
                </Text>
              </View>
            ) : (
              <View key="hero-inactive" className="my-4 items-center px-4">
                <Text className="text-center text-2xl font-semibold text-text dark:text-text-dark">
                  {isMaintenance ? "En revisión técnica" : "Disponible para siembra"}
                </Text>
                <Text className="mt-1 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  {isMaintenance
                    ? "Cambia el estado desde el menú (⋮) para volver a operar."
                    : "Sin lote activo actualmente."}
                </Text>
              </View>
            )}

            {/* Barra segmentada de supervivencia a todo lo ancho */}
            {isActive && survivalRate != null && (
              <View className="mt-1">
                <HeroSegmentedMeter
                  percent={survivalRate}
                  totalMortality={activeTankBatch?.totalMortality}
                  activeColor={meterColor}
                  inactiveColor={theme.backgroundSelected}
                  percentColor={survivalRate < 80 ? meterColor : theme.text}
                />
              </View>
            )}
          </View>

          {/* ── Acciones principales ── */}
          {canRegisterMovement && (
            isActive && activeTankBatch ? (
              activeTankBatch.currentQuantity === 0 ? (
                <TouchableOpacity
                  key="action-harvest-only"
                  accessibilityRole="button"
                  activeOpacity={0.85}
                  disabled={isHarvesting}
                  onPress={confirmHarvestActiveBatch}
                  className="mb-6 flex-row items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 dark:bg-primary-dark"
                >
                  {isHarvesting ? (
                    <ActivityIndicator size="small" color={theme.primaryForeground} />
                  ) : (
                    <MaterialCommunityIcons
                      name="basket-check-outline"
                      size={18}
                      color={theme.primaryForeground}
                    />
                  )}
                  <Text className="text-sm font-semibold text-primaryForeground dark:text-primaryForeground-dark">
                    {isHarvesting ? "Cerrando lote..." : "Cerrar lote"}
                  </Text>
                </TouchableOpacity>
              ) : (
                <View className="mb-6 flex-row gap-2.5">
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.85}
                    disabled={isHarvesting}
                    onPress={() => setShowMovementSheet(true)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl bg-primary px-3 py-3.5 dark:bg-primary-dark"
                  >
                    <MaterialCommunityIcons
                      name="plus"
                      size={18}
                      color={theme.primaryForeground}
                    />
                    <Text
                      maxFontSizeMultiplier={1.15}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      className="text-sm font-semibold text-primaryForeground dark:text-primaryForeground-dark"
                    >
                      Movimiento
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.8}
                    disabled={isHarvesting}
                    onPress={confirmHarvestActiveBatch}
                    className="flex-row items-center justify-center gap-1.5 rounded-2xl bg-primary/10 px-3.5 py-3.5 dark:bg-primary-dark/15"
                  >
                    {isHarvesting ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <MaterialCommunityIcons
                        name="basket-check-outline"
                        size={17}
                        color={theme.primary}
                      />
                    )}
                    <Text
                      maxFontSizeMultiplier={1.15}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      className="text-sm font-semibold text-primary dark:text-primary-dark"
                    >
                      {isHarvesting ? "Cerrando..." : "Cerrar lote"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )
            ) : (
              <TouchableOpacity
                key="action-sowing"
                accessibilityRole="button"
                activeOpacity={0.85}
                onPress={() => setShowMovementSheet(true)}
                className="mb-6 flex-row items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 dark:bg-primary-dark"
              >
                <MaterialCommunityIcons
                  name={statusConfig.form === "sowing" ? "sprout" : "plus"}
                  size={18}
                  color={theme.primaryForeground}
                />
                <Text className="text-sm font-semibold text-primaryForeground dark:text-primaryForeground-dark">
                  {statusConfig.form === "sowing"
                    ? "Iniciar siembra"
                    : "Registrar movimiento"}
                </Text>
              </TouchableOpacity>
            )
          )}

          {/* ── Movimientos full-width con divisores finos ── */}
          <View className="border-t border-border/60 pt-5 dark:border-border-dark/60">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-text dark:text-text-dark">
                Movimientos
              </Text>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Filtrar movimientos"
                activeOpacity={0.7}
                onPress={() => setShowFilterSheet(true)}
                className="flex-row items-center gap-1 rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: hasActiveFilter
                    ? theme.primary + "16"
                    : "transparent",
                }}
              >
                <MaterialCommunityIcons
                  name="tune-variant"
                  size={14}
                  color={hasActiveFilter ? theme.primary : theme.textSecondary}
                />
                <Text
                  className={`text-xs font-medium ${
                    hasActiveFilter
                      ? "text-primary dark:text-primary-dark"
                      : "text-textSecondary dark:text-textSecondary-dark"
                  }`}
                >
                  Filtrar
                </Text>
              </TouchableOpacity>
            </View>

            {/* Chips discretos solo si hay un filtro activo */}
            {hasActiveFilter && (
              <View className="mb-2.5 flex-row flex-wrap items-center gap-1.5">
                {isCustomBatchFilter && (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setChosenBatch(null)}
                    className="flex-row items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 dark:bg-primary-dark/15"
                  >
                    <Text className="text-[11px] font-medium text-primary dark:text-primary-dark">
                      {selectedBatch ? getBatchLabel(selectedBatch) : "Todos los lotes"}
                    </Text>
                    <MaterialCommunityIcons
                      name="close"
                      size={12}
                      color={theme.primary}
                    />
                  </TouchableOpacity>
                )}

                {selectedDate && (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setSelectedDate(null)}
                    className="flex-row items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 dark:bg-primary-dark/15"
                  >
                    <Text className="text-[11px] font-medium text-primary dark:text-primary-dark">
                      {selectedDate.toLocaleDateString("es-MX", {
                        day: "numeric",
                        month: "short",
                      })}
                    </Text>
                    <MaterialCommunityIcons
                      name="close"
                      size={12}
                      color={theme.primary}
                    />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {isMovementLoading ? (
              <ActivityIndicator className="py-8" size="small" color={theme.primary} />
            ) : groupedMovements.length === 0 ? (
              <View className="items-center justify-center py-8">
                <MaterialCommunityIcons
                  name="calendar-blank-outline"
                  size={22}
                  color={theme.textTertiary}
                />
                <Text className="mt-1.5 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  {selectedDate
                    ? "Sin movimientos en esta fecha."
                    : "Sin movimientos registrados."}
                </Text>
              </View>
            ) : (
              groupedMovements.map((group, groupIndex) => (
                <View key={group.key}>
                  <Text
                    className={`pb-1 text-[10px] font-semibold uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark ${
                      groupIndex > 0 ? "pt-4" : "pt-2"
                    }`}
                  >
                    {group.heading}
                  </Text>

                  {group.items.map((movement, index) => {
                    const isTransfer = movement.movementType === MovementType.TRANSFER;
                    const isSale = movement.movementType === MovementType.SALE;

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
                          style={{ backgroundColor: iconColor + "14" }}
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
                            className="text-sm font-medium text-text dark:text-text-dark"
                            numberOfLines={1}
                          >
                            {getMovementLabel(movement)}
                          </Text>
                          <Text
                            className="mt-0.5 text-xs text-textTertiary dark:text-textTertiary-dark"
                            numberOfLines={1}
                          >
                            {getMovementMeta(movement)}
                          </Text>
                        </View>

                        <Text className="text-sm font-semibold tabular-nums text-text dark:text-text-dark">
                          {movement.quantity.toLocaleString("es-MX")}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        </View>
      </ScreenLayout>

      {/* ── Bottom Sheet: Opciones del tanque (Estado, Lotes, Eliminar) ── */}
      <Modal
        visible={showOptionsSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOptionsSheet(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowOptionsSheet(false)}
          />
          <View className="rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
            <View className="mb-4 items-center">
              <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
            </View>

            <View className="mb-4 flex-row items-center justify-between">
              <Text className="text-base font-bold text-text dark:text-text-dark">
                Opciones · Tanque {String(currentTank.tankNumber).padStart(2, "0")}
              </Text>
              {isSavingStatus && (
                <Text className="text-xs font-medium text-primary dark:text-primary-dark">
                  Guardando...
                </Text>
              )}
            </View>

            {/* Cambiar estado */}
            <Text className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
              Estado operativo
            </Text>
            <View className="mb-5 flex-row rounded-xl border border-border bg-background p-1 dark:border-border-dark dark:bg-background-dark">
              {[
                { value: TankStatus.ACTIVE, label: "Activo" },
                { value: TankStatus.EMPTY, label: "Vacío" },
                { value: TankStatus.MAINTENANCE, label: "Mantenimiento" },
              ].map((opt) => {
                const isSelected = status === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    disabled={isSavingStatus}
                    activeOpacity={0.75}
                    onPress={() => requestStatusChange(opt.value)}
                    className={`flex-1 items-center justify-center rounded-lg py-2 ${
                      isSelected
                        ? "bg-backgroundElement dark:bg-backgroundSelected-dark"
                        : "bg-transparent"
                    }`}
                  >
                    <Text
                      maxFontSizeMultiplier={1.12}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      className={`px-1 text-xs ${
                        isSelected
                          ? "font-bold text-text dark:text-text-dark"
                          : "font-medium text-textSecondary dark:text-textSecondary-dark"
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Reporte del lote activo */}
            {activeTankBatch && (
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.75}
                onPress={() => {
                  setShowOptionsSheet(false);
                  router.push({
                    pathname: "/batches/[batchId]/report",
                    params: { batchId: activeTankBatch.id },
                  });
                }}
                className="mb-2 flex-row items-center justify-between rounded-xl border border-border bg-background px-3.5 py-3 dark:border-border-dark dark:bg-background-dark"
              >
                <View className="flex-row items-center gap-3">
                  <MaterialCommunityIcons
                    name="file-chart-outline"
                    size={19}
                    color={theme.primary}
                  />
                  <View>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      Reporte del lote activo
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      Balance acumulado y línea de tiempo
                    </Text>
                  </View>
                </View>

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>
            )}

            {/* Historial de lotes */}
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.75}
              onPress={() => {
                setShowOptionsSheet(false);
                router.push(`/tanks/${id}/batches`);
              }}
              className="mb-2 flex-row items-center justify-between rounded-xl border border-border bg-background px-3.5 py-3 dark:border-border-dark dark:bg-background-dark"
            >
              <View className="flex-row items-center gap-3">
                <MaterialCommunityIcons
                  name="layers-outline"
                  size={19}
                  color={theme.primary}
                />
                <View>
                  <Text className="text-sm font-semibold text-text dark:text-text-dark">
                    Historial de lotes
                  </Text>
                  <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                    Siembras activas y cosechadas
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Text className="text-xs font-semibold text-textSecondary dark:text-textSecondary-dark">
                  {tankBatches.length}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={theme.textTertiary}
                />
              </View>
            </TouchableOpacity>

            {/* Eliminar tanque */}
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.75}
              disabled={isDeleting}
              onPress={confirmDeleteTank}
              className="mt-2 flex-row items-center gap-3 rounded-xl px-3.5 py-3"
            >
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={19}
                color={theme.danger}
              />
              <Text className="text-sm font-semibold text-danger dark:text-danger-dark">
                {isDeleting ? "Eliminando..." : "Eliminar tanque"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Bottom Sheet: Filtrar movimientos (Lote + Fecha) ── */}
      <Modal
        visible={showFilterSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFilterSheet(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowFilterSheet(false)}
          />
          <View className="rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
            <View className="mb-4 items-center">
              <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
            </View>

            <View className="mb-4 flex-row items-center justify-between">
              <Text className="text-base font-bold text-text dark:text-text-dark">
                Filtrar movimientos
              </Text>
              {hasActiveFilter && (
                <TouchableOpacity
                  onPress={() => {
                    setChosenBatch(null);
                    setSelectedDate(null);
                    setShowFilterSheet(false);
                  }}
                >
                  <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                    Restablecer
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <View className="gap-2.5">
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  setShowFilterSheet(false);
                  setShowBatchPicker(true);
                }}
                className="flex-row items-center justify-between rounded-xl border border-border bg-background px-3.5 py-3 dark:border-border-dark dark:bg-background-dark"
              >
                <View className="flex-row items-center gap-3">
                  <MaterialCommunityIcons
                    name="layers-outline"
                    size={18}
                    color={theme.primary}
                  />
                  <View>
                    <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                      Lote
                    </Text>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      {selectedBatch ? getBatchLabel(selectedBatch) : "Histórico completo"}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  setShowFilterSheet(false);
                  setShowDatePicker(true);
                }}
                className="flex-row items-center justify-between rounded-xl border border-border bg-background px-3.5 py-3 dark:border-border-dark dark:bg-background-dark"
              >
                <View className="flex-row items-center gap-3">
                  <MaterialCommunityIcons
                    name="calendar-range"
                    size={18}
                    color={theme.primary}
                  />
                  <View>
                    <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                      Fecha
                    </Text>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      {selectedDate
                        ? selectedDate.toLocaleDateString("es-MX", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })
                        : "Todos los días"}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Bottom Sheet: Siembra / Eventos diarios ── */}
      <KeyboardModalSheet
        visible={showMovementSheet}
        onRequestClose={() => setShowMovementSheet(false)}
      >
        <View className="mb-3 items-center">
          <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
        </View>

        <View className="mb-4 flex-row items-center justify-between">
          <View>
            <Text className="text-lg font-bold text-text dark:text-text-dark">
              {statusConfig.form === "sowing"
                ? "Iniciar siembra"
                : "Registrar movimiento"}
            </Text>
            <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
              Tanque {String(currentTank.tankNumber).padStart(2, "0")}
            </Text>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Cerrar formulario"
            onPress={() => setShowMovementSheet(false)}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
          >
            <MaterialCommunityIcons
              name="close"
              size={20}
              color={theme.textSecondary}
            />
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={movementScrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <MovementForm
            embedded
            formType={statusConfig.form as "sowing" | "daily"}
            tankId={currentTank.id}
            maxQuantity={activeTankBatch?.currentQuantity}
            availableTanks={tanks.filter((tank) => tank.id !== currentTank.id)}
            onNotesFocus={() => {
              setTimeout(() => {
                movementScrollRef.current?.scrollToEnd({ animated: true });
              }, 160);
            }}
            onSave={async (movementData) => {
              if (movementData.type === "Siembra") {
                try {
                  await createBatch({
                    tankId: movementData.tankId,
                    initialQuantity: movementData.initialQuantity,
                    stockingDate: movementData.stockingDate,
                  });
                  setOverrideStatus(null);
                  setShowMovementSheet(false);
                  toast.show({
                    message: "La siembra se inició correctamente.",
                    type: "success",
                  });
                } catch (error) {
                  toast.show({
                    message: getErrorMessage(
                      error,
                      "No se pudo iniciar la siembra.",
                    ),
                    type: "error",
                  });
                }
                return;
              }

              if (!activeTankBatch) {
                toast.show({
                  message:
                    "Este tanque no tiene un lote activo para registrar movimientos.",
                  type: "error",
                });
                return;
              }

              try {
                if (movementData.type === MovementType.TRANSFER) {
                  await createTankMovementTransfer({
                    batchId: activeTankBatch.id,
                    destinationTankId: movementData.destinationTankId,
                    quantity: movementData.quantity,
                    movementDate: movementData.movementDate,
                    notes: movementData.notes,
                  });
                } else {
                  await createTankMovementOutflows({
                    batchId: activeTankBatch.id,
                    movementType: movementData.type,
                    quantity: movementData.quantity,
                    movementDate: movementData.movementDate,
                    notes: movementData.notes,
                  });
                }

                setShowMovementSheet(false);
                toast.show({
                  message: "El movimiento se registró correctamente.",
                  type: "success",
                });
              } catch (error) {
                toast.show({
                  message: getErrorMessage(
                    error,
                    "No se pudo registrar el movimiento.",
                  ),
                  type: "error",
                });
              }
            }}
          />
        </ScrollView>
      </KeyboardModalSheet>

      <BatchScopePicker
        visible={showBatchPicker}
        batches={tankBatches}
        selectedBatchId={selectedBatchId}
        activeBatchId={activeTankBatch?.id ?? null}
        onSelect={handleBatchSelect}
        onClose={() => setShowBatchPicker(false)}
      />

      <DayPickerModal
        visible={showDatePicker}
        selectedDate={selectedDate ?? new Date()}
        movementDates={movementDates}
        onDateChange={(date) => {
          setSelectedDate(date);
        }}
        onClose={() => setShowDatePicker(false)}
      />
    </>
  );
}

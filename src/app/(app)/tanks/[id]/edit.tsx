import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { logger } from "@/core/utils/logger";
import {
  useBatches,
  useCreateBatch,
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
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";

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

export default function EditTankScreen() {
  const { id, action } = useLocalSearchParams<{ id?: string; action?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const toast = useToast();
  const showToast = toast.show;

  const { tanks, fetchTanks, isLoading: isTanksLoading } = useTanks();
  const { mutateAsync: updateTank } = useUpdateTank();
  const { mutateAsync: deleteTank } = useDeleteTank();
  const { batches, fetchBatches, error: batchesError } = useBatches();
  const { mutateAsync: createBatch } = useCreateBatch();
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
  const activeTankBatch = useMemo(
    () =>
      currentTank
        ? getActiveBatchByTankId(batches).get(currentTank.id)
        : undefined,
    [batches, currentTank],
  );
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
    if (
      activeTankBatch?.currentQuantity != null &&
      activeTankBatch?.initialQuantity != null &&
      activeTankBatch.initialQuantity > 0
    ) {
      return Math.min(
        100,
        Math.max(
          0,
          Math.round(
            (activeTankBatch.currentQuantity / activeTankBatch.initialQuantity) * 100,
          ),
        ),
      );
    }
    return null;
  }, [activeTankBatch]);

  const [overrideStatus, setOverrideStatus] = useState<TankStatus | null>(null);
  const status = overrideStatus ?? currentTank?.tankStatus ?? TankStatus.EMPTY;

  const [showMovementSheet, setShowMovementSheet] = useState(
    () => action === "sowing" && status === TankStatus.EMPTY,
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [chosenBatch, setChosenBatch] = useState<{
    tankId: string;
    batchId: string | null;
  } | null>(null);
  const [showBatchPicker, setShowBatchPicker] = useState(false);

  const defaultBatch = useMemo(() => getDefaultTankBatch(batches, id), [batches, id]);
  const selectedBatchId =
    chosenBatch && chosenBatch.tankId === id
      ? chosenBatch.batchId
      : defaultBatch?.id ?? null;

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
        return movement.sourceTankId === currentTank?.id
          ? "Salida a otro tanque"
          : "Ingreso desde otro tanque";
      case MovementType.SALE:
        return "Venta comercial";
      case MovementType.MORTALITY:
        return "Baja por mortalidad";
    }
  }

  function getMovementDescription(movement: TankMovement) {
    if (movement.movementType === MovementType.TRANSFER) {
      if (movement.sourceTankId === currentTank?.id && movement.destinationTank) {
        return `Destino: Tanque ${String(movement.destinationTank.tankNumber).padStart(2, "0")}`;
      }
      if (movement.sourceTank) {
        return `Origen: Tanque ${String(movement.sourceTank.tankNumber).padStart(2, "0")}`;
      }
    }
    if (movement.notes?.trim()) return movement.notes;
    if (movement.movementType === MovementType.SALE) return "Salida de biomasa comercial";
    if (movement.movementType === MovementType.MORTALITY) return "Registro de mortandad";
    return "Traslado registrado";
  }

  async function applyStatusChange(nextStatus: TankStatus) {
    if (!id || !currentTank) return;

    const previousStatus = currentTank.tankStatus;
    setOverrideStatus(nextStatus);
    setIsSavingStatus(true);
    try {
      await updateTank({ tankId: id, data: { tankStatus: nextStatus } });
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
          <View className="mt-3 gap-2">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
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

  const statusBg = isActive
    ? theme.success + "14"
    : isMaintenance
      ? theme.warning + "14"
      : theme.backgroundSelected;

  return (
    <>
      <ScreenLayout
        title={`Tanque ${String(currentTank.tankNumber).padStart(2, "0")}`}
        showBackButton={true}
        isScrollable
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
      >
        <View>
          {/* ── Resumen principal del tanque ── */}
          <View className="mb-3 overflow-hidden rounded-2xl border border-border bg-backgroundElement dark:border-border-dark dark:bg-backgroundElement-dark">
            <View
              style={{
                backgroundColor: isActive
                  ? survivalRate !== null && survivalRate < 80
                    ? theme.warning
                    : theme.success
                  : isMaintenance
                    ? theme.warning
                    : theme.border,
                height: 3,
              }}
            />

            <View className="px-4 py-3.5">
              <View className="flex-row items-center justify-between gap-2">
                {isActive ? (
                  <View className="shrink flex-row items-baseline gap-1.5">
                    <Text className="text-3xl font-bold tracking-tight text-text dark:text-text-dark">
                      {activeTankBatch?.currentQuantity != null
                        ? activeTankBatch.currentQuantity.toLocaleString("es-MX")
                        : "--"}
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      organismos
                    </Text>
                  </View>
                ) : (
                  <View>
                    <Text className="text-base font-bold text-text dark:text-text-dark">
                      {isMaintenance ? "En mantenimiento" : "Disponible para siembra"}
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      {isMaintenance
                        ? "Cambia el estado cuando termine la revisión"
                        : "Sin lote activo actualmente"}
                    </Text>
                  </View>
                )}

                <View
                  style={{ backgroundColor: statusBg }}
                  className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1"
                >
                  <View
                    style={{ backgroundColor: statusColor }}
                    className="h-1.5 w-1.5 rounded-full"
                  />
                  <Text
                    style={{ color: statusColor }}
                    className="text-xs font-semibold"
                  >
                    {statusConfig.label}
                  </Text>
                </View>
              </View>

              {isActive && (
                <>
                  {survivalRate != null && (
                    <View className="mt-3">
                      <View className="mb-1 flex-row items-center justify-between">
                        <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                          Supervivencia del lote
                        </Text>
                        <Text
                          style={{
                            color: survivalRate >= 80 ? theme.success : theme.warning,
                          }}
                          className="text-[11px] font-bold"
                        >
                          {survivalRate}%
                        </Text>
                      </View>
                      <View className="h-1.5 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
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

                  <View className="mt-3 flex-row items-center gap-4 border-t border-border/60 pt-2.5 dark:border-border-dark/60">
                    {daysInCulture != null && (
                      <View className="flex-row items-center gap-1">
                        <MaterialCommunityIcons
                          name="clock-outline"
                          size={13}
                          color={theme.textTertiary}
                        />
                        <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                          Cultivo:{" "}
                          <Text className="font-semibold text-text dark:text-text-dark">
                            {daysInCulture} {daysInCulture === 1 ? "día" : "días"}
                          </Text>
                        </Text>
                      </View>
                    )}
                    {stockingDate && (
                      <View className="flex-row items-center gap-1">
                        <MaterialCommunityIcons
                          name="calendar-outline"
                          size={13}
                          color={theme.textTertiary}
                        />
                        <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                          {stockingDate}
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              )}
            </View>
          </View>

          {/* ── Acciones principales ── */}
          <View className="mb-4 flex-row gap-2">
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!canRegisterMovement}
              onPress={() => setShowMovementSheet(true)}
              className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-3 ${
                canRegisterMovement
                  ? "bg-primary dark:bg-primary-dark"
                  : "border border-border bg-backgroundSelected opacity-60 dark:border-border-dark dark:bg-backgroundSelected-dark"
              }`}
            >
              <MaterialCommunityIcons
                name={
                  isMaintenance
                    ? "wrench-outline"
                    : statusConfig.form === "sowing"
                      ? "sprout"
                      : "plus"
                }
                size={16}
                color={
                  canRegisterMovement ? theme.primaryForeground : theme.textSecondary
                }
              />
              <Text
                className={`text-xs font-bold ${
                  canRegisterMovement
                    ? "text-primaryForeground dark:text-primaryForeground-dark"
                    : "text-textSecondary dark:text-textSecondary-dark"
                }`}
              >
                {isMaintenance
                  ? "En mantenimiento"
                  : statusConfig.form === "sowing"
                    ? "Iniciar siembra"
                    : "Registrar evento"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() =>
                router.push({
                  pathname: "/tanks/[id]/map",
                  params: { id: String(currentTank.id) },
                })
              }
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-border bg-backgroundElement px-3 py-3 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <MaterialCommunityIcons
                name="map-marker-path"
                size={16}
                color={theme.primary}
              />
              <Text className="text-xs font-bold text-text dark:text-text-dark">
                Mapa de traslados
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── Estado operativo ── */}
          <View className="mb-4">
            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
                Estado del tanque
              </Text>
              {isSavingStatus && (
                <Text className="text-[11px] font-medium text-primary dark:text-primary-dark">
                  Guardando...
                </Text>
              )}
            </View>

            <View className="flex-row rounded-xl border border-border bg-backgroundElement p-1 dark:border-border-dark dark:bg-backgroundElement-dark">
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
                    onPress={() => requestStatusChange(opt.value)}
                    className={`flex-1 items-center justify-center rounded-lg py-2 ${
                      isSelected
                        ? "bg-backgroundSelected dark:bg-backgroundSelected-dark"
                        : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-xs ${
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
          </View>

          {/* ── Acceso a Lotes ── */}
          <View className="mb-4">
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => router.push(`/tanks/${id}/batches`)}
              className="flex-row items-center justify-between rounded-xl border border-border bg-backgroundElement px-3.5 py-3 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <View className="flex-row items-center gap-2.5">
                <View className="h-8 w-8 items-center justify-center rounded-lg bg-primary/10 dark:bg-primary-dark/15">
                  <MaterialCommunityIcons
                    name="format-list-bulleted"
                    size={16}
                    color={theme.primary}
                  />
                </View>
                <View>
                  <Text className="text-xs font-bold text-text dark:text-text-dark">
                    Historial de lotes
                  </Text>
                  <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                    Ver siembras activas y cosechadas
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-1.5">
                <View className="rounded-full bg-backgroundSelected px-2 py-0.5 dark:bg-backgroundSelected-dark">
                  <Text className="text-[11px] font-bold text-textSecondary dark:text-textSecondary-dark">
                    {tankBatches.length}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={theme.textTertiary}
                />
              </View>
            </TouchableOpacity>
          </View>

          {/* ── Historial de movimientos (agrupado por fecha) ── */}
          <View className="mb-5">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
                Movimientos {selectedDate ? "del día" : "recientes"}
              </Text>

              <View className="flex-row items-center gap-1.5">
                {selectedDate && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Ver todos los días"
                    onPress={() => setSelectedDate(null)}
                    className="rounded-lg bg-primary/10 px-2 py-1 dark:bg-primary-dark/15"
                  >
                    <Text className="text-[11px] font-semibold text-primary dark:text-primary-dark">
                      Ver todos
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Filtrar movimientos por fecha"
                  onPress={() => setShowDatePicker(true)}
                  className="flex-row items-center gap-1 rounded-lg border border-border bg-backgroundElement px-2.5 py-1 dark:border-border-dark dark:bg-backgroundElement-dark"
                >
                  <MaterialCommunityIcons
                    name="calendar-range"
                    size={13}
                    color={theme.primary}
                  />
                  <Text className="text-[11px] font-semibold text-text dark:text-text-dark">
                    {selectedDate
                      ? selectedDate.toLocaleDateString("es-MX", {
                          day: "numeric",
                          month: "short",
                        })
                      : "Filtrar fecha"}
                  </Text>
                  <MaterialCommunityIcons
                    name="chevron-down"
                    size={13}
                    color={theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cambiar lote del historial"
              onPress={() => setShowBatchPicker(true)}
              className="mb-2 flex-row items-center justify-between rounded-xl border border-border bg-backgroundElement px-3 py-2 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <View className="flex-1 flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="layers-outline"
                  size={14}
                  color={theme.primary}
                />
                <Text
                  numberOfLines={1}
                  className="flex-1 text-xs font-semibold text-text dark:text-text-dark"
                >
                  {selectedBatch ? getBatchLabel(selectedBatch) : "Histórico completo"}
                </Text>
              </View>
              <MaterialCommunityIcons
                name="chevron-down"
                size={15}
                color={theme.textSecondary}
              />
            </TouchableOpacity>

            <View className="rounded-2xl border border-border bg-backgroundElement px-3.5 py-1.5 dark:border-border-dark dark:bg-backgroundElement-dark">
              {isMovementLoading ? (
                <ActivityIndicator className="py-5" size="small" color={theme.primary} />
              ) : groupedMovements.length === 0 ? (
                <View className="items-center justify-center py-6">
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={24}
                    color={theme.textTertiary}
                  />
                  <Text className="mt-1.5 text-center text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                    {selectedDate
                      ? "Sin movimientos en esta fecha."
                      : selectedBatchId
                        ? "Este lote aún no tiene movimientos."
                        : "Este tanque aún no tiene movimientos."}
                  </Text>
                  {selectedDate && (
                    <TouchableOpacity
                      onPress={() => setSelectedDate(null)}
                      className="mt-2"
                    >
                      <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                        Mostrar todos los recientes
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                groupedMovements.map((group, groupIndex) => (
                  <View key={group.key} className={groupIndex > 0 ? "mt-2" : undefined}>
                    <View
                      className={`py-1.5 ${
                        groupIndex > 0
                          ? "border-t border-border/60 pt-2.5 dark:border-border-dark/60"
                          : ""
                      }`}
                    >
                      <Text className="text-[10px] font-bold uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
                        {group.heading}
                      </Text>
                    </View>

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
                          : "skull-outline";

                      return (
                        <View
                          key={movement.id}
                          className={`flex-row items-start py-2.5 ${
                            index > 0
                              ? "border-t border-border/40 dark:border-border-dark/40"
                              : ""
                          }`}
                        >
                          <View
                            style={{ backgroundColor: iconColor + "18" }}
                            className="mr-2.5 h-8 w-8 items-center justify-center rounded-lg"
                          >
                            <MaterialCommunityIcons
                              name={iconName}
                              size={16}
                              color={iconColor}
                            />
                          </View>

                          <View className="flex-1">
                            <View className="flex-row items-center justify-between gap-2">
                              <Text className="text-xs font-bold text-text dark:text-text-dark">
                                {getMovementLabel(movement)}
                              </Text>
                              <Text className="text-xs font-bold text-text dark:text-text-dark">
                                {movement.quantity.toLocaleString("es-MX")} org.
                              </Text>
                            </View>

                            <Text className="mt-0.5 text-[11px] text-textSecondary dark:text-textSecondary-dark">
                              {getMovementDescription(movement)}
                              {selectedBatchId === null
                                ? ` · ${getBatchLabel(
                                    getMovementBatchForTank(movement, id),
                                  )}`
                                : ""}
                              {" · "}
                              {new Date(movement.movementDate).toLocaleTimeString(
                                "es-MX",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ))
              )}
            </View>
          </View>

          <View className="mb-2 border-t border-border/60 pt-4 dark:border-border-dark/60">
            <Button
              title="Eliminar estanque"
              variant="dangerOutline"
              onPress={confirmDeleteTank}
              loading={isDeleting}
              icon={
                !isDeleting ? (
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={15}
                    color={theme.danger}
                  />
                ) : undefined
              }
            />
          </View>
        </View>
      </ScreenLayout>

      {/* ── Bottom Sheet para Siembra / Eventos diarios ── */}
      <Modal
        visible={showMovementSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMovementSheet(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1"
        >
          <View className="flex-1 justify-end bg-black/50">
            <Pressable
              className="absolute inset-0"
              onPress={() => setShowMovementSheet(false)}
            />

            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View className="max-h-[90%] rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
                <View className="mb-3 items-center">
                  <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
                </View>

                <View className="mb-4 flex-row items-center justify-between">
                  <View>
                    <Text className="text-lg font-bold text-text dark:text-text-dark">
                      {statusConfig.form === "sowing"
                        ? "Iniciar siembra"
                        : "Registrar evento"}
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
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  <MovementForm
                    embedded
                    formType={statusConfig.form as "sowing" | "daily"}
                    tankId={currentTank.id}
                    maxQuantity={activeTankBatch?.currentQuantity}
                    availableTanks={tanks.filter((tank) => tank.id !== currentTank.id)}
                    onSave={async (movementData) => {
                      if (movementData.type === "Siembra") {
                        try {
                          await createBatch({
                            tankId: movementData.tankId,
                            initialQuantity: movementData.initialQuantity,
                            stockingDate: movementData.stockingDate,
                          });
                          await fetchTanks();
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
                        let refreshFailed = false;
                        try {
                          await Promise.all([
                            fetchBatches(),
                            fetchTanks(),
                            fetchTankMovements(),
                          ]);
                        } catch (refreshError) {
                          refreshFailed = true;
                          logger.error(
                            "Error al actualizar datos después del movimiento:",
                            refreshError,
                          );
                        }
                        if (refreshFailed) {
                          toast.show({
                            message:
                              "El movimiento se guardó, pero no se pudieron actualizar los datos de la pantalla.",
                            type: "info",
                          });
                        } else {
                          toast.show({
                            message: "El movimiento se registró correctamente.",
                            type: "success",
                          });
                        }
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
              </View>
            </TouchableWithoutFeedback>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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

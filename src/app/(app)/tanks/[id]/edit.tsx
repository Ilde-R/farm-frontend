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
  getLatestMovementDate,
  getMovementBatchForTank,
  getMovementBatchIdForTank,
} from "@/features/tank-movements/utils/movement-batch";
import DayPickerModal from "@/features/tanks/components/day-picker-modal";
import MovementForm from "@/features/tanks/components/movement-form";
import { TANK_STATUS_CONFIG } from "@/features/tanks/constants/tank.constants";
import {
  useDeleteTank,
  useTanks,
  useUpdateTank,
} from "@/features/tanks/hooks/use-tanks";
import { TankStatus } from "@/features/tanks/types/tank";
import { getDaysInCulture } from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export default function EditTankScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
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

  // Tasa de supervivencia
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

  const [showDailyForm, setShowDailyForm] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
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

  const latestMovementTime = movementDates.reduce(
    (latest, date) => Math.max(latest, date.getTime()),
    0,
  );

  const hasPickedDate = useRef(false);

  const selectedBatch = selectedBatchId
    ? tankBatches.find((batch) => batch.id === selectedBatchId) ?? null
    : null;

  function handleBatchSelect(batchId: string | null) {
    if (!id) return;

    setChosenBatch({ tankId: id, batchId });
    setShowBatchPicker(false);
    hasPickedDate.current = false;

    const scopedMovements = batchId
      ? [...movementsById.values()].filter(
          (movement) =>
            getMovementBatchIdForTank(movement, id) === batchId,
        )
      : [...movementsById.values()];
    const latest = getLatestMovementDate(scopedMovements);

    if (latest) setSelectedDate(latest);
  }

  useEffect(() => {
    if (hasPickedDate.current || latestMovementTime === 0) return;
    setSelectedDate((current) =>
      current.getTime() === latestMovementTime ? current : new Date(latestMovementTime),
    );
  }, [latestMovementTime]);

  const selectedDateMovements = scopeMovements
    .filter((movement) => {
      const movementDate = new Date(movement.movementDate);
      return (
        movementDate.getFullYear() === selectedDate.getFullYear() &&
        movementDate.getMonth() === selectedDate.getMonth() &&
        movementDate.getDate() === selectedDate.getDate()
      );
    })
    .sort(
      (first, second) =>
        new Date(second.movementDate).getTime() -
        new Date(first.movementDate).getTime(),
    );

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
        return `Destino: Tanque ${movement.destinationTank.tankNumber}`;
      }
      if (movement.sourceTank) {
        return `Origen: Tanque ${movement.sourceTank.tankNumber}`;
      }
    }
    if (movement.notes?.trim()) return movement.notes;
    if (movement.movementType === MovementType.SALE) return "Salida de biomasa comercial";
    if (movement.movementType === MovementType.MORTALITY) return "Registro de mortandad";
    return "Traslado registrado";
  }

  async function handleStatusChange(nextStatus: TankStatus) {
    if (!id) {
      toast.show({ message: "No se encontró el ID del tanque.", type: "error" });
      return;
    }

    if (!currentTank) {
      toast.show({
        message: "Los datos del tanque aún no se han cargado. Espera un momento.",
        type: "error",
      });
      return;
    }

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
          <View className="mb-3 rounded-xl border border-border bg-backgroundElement px-3 py-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
            <View className="flex-row items-center justify-between gap-2">
              {isActive ? (
                <View className="shrink flex-row items-baseline gap-1.5">
                  <Text className="text-2xl font-bold tracking-tight text-text dark:text-text-dark">
                    {activeTankBatch?.currentQuantity != null
                      ? activeTankBatch.currentQuantity.toLocaleString("es-MX")
                      : "--"}
                  </Text>
                  <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                    organismos
                  </Text>
                </View>
              ) : (
                <Text className="shrink text-sm font-semibold text-textSecondary dark:text-textSecondary-dark">
                  {isMaintenance ? "En mantenimiento" : "Disponible"}
                </Text>
              )}

              <View
                style={{ backgroundColor: statusBg }}
                className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
              >
                <View
                  style={{ backgroundColor: statusColor }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                <Text
                  style={{ color: statusColor }}
                  className="text-[11px] font-semibold"
                >
                  {statusConfig.label}
                </Text>
              </View>
            </View>

            {isActive && (
              <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
                {survivalRate != null && (
                  <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                    Supervivencia{" "}
                    <Text className="font-semibold text-text dark:text-text-dark">
                      {survivalRate}%
                    </Text>
                  </Text>
                )}
                {daysInCulture != null && (
                  <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                    Cultivo{" "}
                    <Text className="font-semibold text-text dark:text-text-dark">
                      {daysInCulture} d
                    </Text>
                  </Text>
                )}
                {stockingDate && (
                  <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                    Siembra {stockingDate}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Acciones */}
          <View className="mb-3 flex-row gap-2">
            {/* Botón Principal: Registrar movimiento / Iniciar Siembra */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowDailyForm((isOpen) => !isOpen)}
              className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 ${
                showDailyForm
                  ? "border border-border bg-backgroundElement dark:border-border-dark dark:bg-backgroundElement-dark"
                  : "bg-primary"
              }`}
            >
              <MaterialCommunityIcons
                name={
                  showDailyForm
                    ? "close"
                    : statusConfig.form === "sowing"
                    ? "sprout"
                    : "plus"
                }
                size={16}
                color={showDailyForm ? theme.text : theme.primaryForeground}
              />
              <Text
                className={`text-xs font-bold ${
                  showDailyForm
                    ? "text-text dark:text-text-dark"
                    : "text-white"
                }`}
              >
                {showDailyForm
                  ? "Cerrar"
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
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-border bg-backgroundElement px-3 py-2.5 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <MaterialCommunityIcons
                name="map-marker-path"
                size={16}
                color={theme.primary}
              />
              <Text className="text-xs font-bold text-text dark:text-text-dark">
                Mapa
              </Text>
            </TouchableOpacity>
          </View>

          {/* Formulario */}
          {showDailyForm && (
            <View className="mb-3">
              <MovementForm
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
                      setShowDailyForm(false);
                      toast.show({
                        message: "La siembra se inició correctamente.",
                        type: "success",
                      });
                    } catch (error) {
                      toast.show({
                        message: getErrorMessage(error, "No se pudo iniciar la siembra."),
                        type: "error",
                      });
                    }
                    return;
                  }

                  if (!activeTankBatch) {
                    toast.show({
                      message: "Este tanque no tiene un lote activo para registrar movimientos.",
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

                    setShowDailyForm(false);
                    let refreshFailed = false;
                    try {
                      await Promise.all([
                        fetchBatches(),
                        fetchTanks(),
                        fetchTankMovements(),
                      ]);
                    } catch (refreshError) {
                      refreshFailed = true;
                      logger.error("Error al actualizar datos después del movimiento:", refreshError);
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
                      message: getErrorMessage(error, "No se pudo registrar el movimiento."),
                      type: "error",
                    });
                  }
                }}
              />
            </View>
          )}

          {/* Estado */}
          <View className="mb-3">
            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
                Estado
              </Text>
              {isSavingStatus && (
                <Text className="text-[11px] font-medium text-primary">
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
                    onPress={() => void handleStatusChange(opt.value)}
                    className={`flex-1 items-center justify-center rounded-md py-1.5 ${
                      isSelected
                        ? "bg-backgroundSelected dark:bg-backgroundSelected-dark"
                        : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-[11px] ${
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

          {/* Lotes */}
          <View className="mb-3">
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.push(`/tanks/${id}/batches`)}
              className="flex-row items-center justify-between rounded-xl border border-border bg-backgroundElement px-3 py-2.5 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <View className="flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="format-list-bulleted"
                  size={16}
                  color={theme.primary}
                />
                <Text className="text-xs font-semibold text-text dark:text-text-dark">
                  Lotes
                </Text>
              </View>

              <View className="flex-row items-center gap-1">
                <View className="rounded-full bg-backgroundSelected px-2 py-0.5 dark:bg-backgroundSelected-dark">
                  <Text className="text-[10px] font-bold text-textSecondary dark:text-textSecondary-dark">
                    {tankBatches.length}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={16}
                  color={theme.textTertiary}
                />
              </View>
            </TouchableOpacity>
          </View>

          {/* Historial */}
          <View className="mb-4">
            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-[11px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
                Movimientos
              </Text>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cambiar fecha de movimientos"
                onPress={() => setShowDatePicker(true)}
                className="flex-row items-center gap-1 rounded-md border border-border bg-backgroundElement px-2 py-0.5 dark:border-border-dark dark:bg-backgroundElement-dark"
              >
                <MaterialCommunityIcons
                  name="calendar-range"
                  size={13}
                  color={theme.primary}
                />
                <Text className="text-[11px] font-semibold text-text dark:text-text-dark">
                  {selectedDate.toLocaleDateString("es-MX", {
                    day: "numeric",
                    month: "short",
                  })}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={13}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cambiar lote del historial"
              onPress={() => setShowBatchPicker(true)}
              className="mb-1.5 flex-row items-center justify-between rounded-md border border-border bg-backgroundElement px-2 py-1 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <View className="flex-1 flex-row items-center gap-1.5">
                <MaterialCommunityIcons
                  name="layers-outline"
                  size={13}
                  color={theme.primary}
                />
                <Text
                  numberOfLines={1}
                  className="flex-1 text-[11px] font-semibold text-text dark:text-text-dark"
                >
                  {selectedBatch ? getBatchLabel(selectedBatch) : "Histórico completo"}
                </Text>
              </View>
              <MaterialCommunityIcons
                name="chevron-down"
                size={13}
                color={theme.textSecondary}
              />
            </TouchableOpacity>

            <View className="rounded-xl border border-border bg-backgroundElement px-3 py-1 dark:border-border-dark dark:bg-backgroundElement-dark">
              {isMovementLoading ? (
                <ActivityIndicator className="py-4" size="small" color={theme.primary} />
              ) : selectedDateMovements.length === 0 ? (
                <View className="items-center justify-center py-4">
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={22}
                    color={theme.textTertiary}
                  />
                  <Text className="mt-1 text-center text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                    {selectedBatchId
                      ? "Sin movimientos para este lote."
                      : "Sin movimientos este día."}
                  </Text>
                  <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark text-center">
                    Toca la fecha para ver otros días.
                  </Text>
                </View>
              ) : (
                selectedDateMovements.map((movement, index) => {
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
                      className={`flex-row items-start py-2 ${
                        index > 0 ? "border-t border-border/50 dark:border-border-dark/50" : ""
                      }`}
                    >
                      <View
                        style={{ backgroundColor: iconColor + "18" }}
                        className="mr-2.5 h-7 w-7 items-center justify-center rounded-md"
                      >
                        <MaterialCommunityIcons
                          name={iconName}
                          size={15}
                          color={iconColor}
                        />
                      </View>

                      <View className="flex-1">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-[11px] font-bold text-text dark:text-text-dark">
                            {getMovementLabel(movement)}
                          </Text>
                          <Text className="text-[11px] font-bold text-text dark:text-text-dark">
                            {movement.quantity.toLocaleString("es-MX")} org.
                          </Text>
                        </View>

                        <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
                          {getMovementDescription(movement)}
                          {selectedBatchId === null
                            ? ` · ${getBatchLabel(
                                getMovementBatchForTank(movement, id),
                              )}`
                            : ""}
                          {" · "}
                          {new Date(movement.movementDate).toLocaleTimeString("es-MX", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>

          <View className="mb-2">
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
        selectedDate={selectedDate}
        movementDates={movementDates}
        onDateChange={(date) => {
          hasPickedDate.current = true;
          setSelectedDate(date);
        }}
        onClose={() => setShowDatePicker(false)}
      />
    </>
  );
}

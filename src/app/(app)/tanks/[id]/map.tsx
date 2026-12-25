import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { useBatches } from "@/features/batches/hooks/use-batches";
import { getActiveBatchByTankId, getDefaultTankBatch, getTankBatches } from "@/features/batches/utils/batch.utils";
import { BatchStatus } from "@/features/batches/types/batch";
import BatchScopePicker from "@/features/tank-movements/components/batch-scope-picker";
import {
  getBatchLabel,
  getMovementBatchIdForTank,
} from "@/features/tank-movements/utils/movement-batch";
import { useTankMovements } from "@/features/tank-movements/hooks/use-tank-movements";
import {
  MovementType,
  type OtherTankMovementGroup,
  type TankMovement,
  type TankMovementGroup,
} from "@/features/tank-movements/types/tank-movement";
import TankCard, { getTankCardSize } from "@/features/tanks/components/tank-card";
import TankFlowOverlay, {
  type TankConnection,
} from "@/features/tanks/components/tank-flow-overlay";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import { TANK_STATUS_LABELS } from "@/features/tanks/constants/tank.constants";
import { TankStatus, type TankPosition } from "@/features/tanks/types/tank";
import { getDaysInCulture } from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import {
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";

type FlowDirection = "ingreso" | "salida";

const OTHER_MOVEMENT_LABELS: Record<string, string> = {
  [MovementType.SALE]: "Ventas",
  [MovementType.MORTALITY]: "Mortandad",
  [MovementType.TRANSFER]: "Transferencias",
};

export default function MapDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const toast = useToast();
  const tankCardSize = getTankCardSize(width);
  const {
    tanks,
    fetchTanks,
    error: tanksError,
    isLoaded: tanksLoaded,
  } = useTanks();
  const {
    batches,
    fetchBatches,
    error: batchesError,
    isLoaded: batchesLoaded,
  } = useBatches();
  const {
    tankMovements: storedTankMovements,
    fetchTankMovements,
    error: movementsError,
    isLoaded: movementsLoaded,
  } = useTankMovements(id);
  const [tankPositions, setTankPositions] = useState<Record<number, TankPosition>>({});
  const [userFlowChoice, setUserFlowChoice] = useState<{
    scopeKey: string;
    direction: FlowDirection | null;
  } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const loadError = tanksError ?? batchesError ?? movementsError;
  const hasLoaded = tanksLoaded && batchesLoaded && (!id || movementsLoaded);
  const flowProgress = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  const currentTank = tanks.find((tank) => tank.id === id);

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

  const tankBatches = useMemo(() => getTankBatches(batches, id), [batches, id]);
  const activeTankBatch = useMemo(
    () =>
      currentTank
        ? getActiveBatchByTankId(batches).get(currentTank.id)
        : undefined,
    [batches, currentTank],
  );
  const selectedBatch = selectedBatchId
    ? tankBatches.find((batch) => batch.id === selectedBatchId) ?? null
    : null;

  // The movements context is global: ignore data that belongs to another tank
  // so the map never draws stale lines while the new request resolves.
  const tankMovements =
    storedTankMovements && storedTankMovements.tank.id === id
      ? storedTankMovements
      : null;

  const scopedGroups = useMemo(() => {
    if (!tankMovements) {
      return {
        incoming: [] as TankMovementGroup[],
        outgoing: [] as TankMovementGroup[],
        other: [] as OtherTankMovementGroup[],
      };
    }

    function scope<T extends { quantity: number; movements: TankMovement[] }>(
      group: T,
    ): T {
      if (!selectedBatchId) return group;

      const movements = group.movements.filter(
        (movement) =>
          getMovementBatchIdForTank(movement, id) === selectedBatchId,
      );

      return {
        ...group,
        movements,
        quantity: movements.reduce(
          (total, movement) => total + movement.quantity,
          0,
        ),
      } as T;
    }

    const scopeList = <T extends { quantity: number; movements: TankMovement[] }>(
      groups: T[] | undefined,
    ) =>
      (groups ?? []).map(scope).filter((group) => group.movements.length > 0);

    return {
      incoming: scopeList(tankMovements.incoming.fromTanks),
      outgoing: scopeList(tankMovements.outgoing.toTanks),
      other: scopeList(tankMovements.outgoing.otherMovements),
    };
  }, [tankMovements, selectedBatchId, id]);

  const loadData = useCallback(() => {
    return Promise.all([fetchTanks(), fetchBatches(), fetchTankMovements()]);
  }, [fetchTanks, fetchBatches, fetchTankMovements]);

  const hasFocusedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedRef.current) {
        hasFocusedRef.current = true;
        return;
      }

      // Queries fetch on mount; this refreshes the data when returning to the screen.
      void loadData().catch(() => {
        // Errors are exposed through the query errors and rendered inline.
      });
    }, [loadData]),
  );

  function handleRetry() {
    void loadData().catch((error) => {
      const message = getErrorMessage(error, "No se pudieron cargar los datos del mapa.");
      toast.show({
        message,
        type: "error",
      });
    });
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadData();
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudieron cargar los datos del mapa."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  const flowFrame = useFrameCallback(({ timeSincePreviousFrame }) => {
    const elapsedMilliseconds = timeSincePreviousFrame ?? 0;
    flowProgress.value = (flowProgress.value + elapsedMilliseconds / 2400) % 1;
  }, false);

  const incomingGroups = scopedGroups.incoming;
  const outgoingGroups = scopedGroups.outgoing;
  const otherMovements = scopedGroups.other;

  const hasIngreso = incomingGroups.length > 0;
  const hasSalida = outgoingGroups.length > 0 || otherMovements.length > 0;
  const flowScopeKey = `${id ?? ""}:${selectedBatchId ?? "all"}`;
  const defaultFlowDirection: FlowDirection | null = hasSalida
    ? "salida"
    : hasIngreso
      ? "ingreso"
      : null;
  const flowDirection =
    userFlowChoice && userFlowChoice.scopeKey === flowScopeKey
      ? userFlowChoice.direction
      : defaultFlowDirection;

  const setFlowDirection = useCallback(
    (direction: FlowDirection | null) => {
      setUserFlowChoice({ scopeKey: flowScopeKey, direction });
    },
    [flowScopeKey],
  );

  useEffect(() => {
    flowFrame.setActive(flowDirection !== null && !reducedMotion);
  }, [flowDirection, flowFrame, reducedMotion]);

  const currentTankNumber = tankMovements?.tank.tankNumber ?? null;
  const allConnections: TankConnection[] = [
    ...incomingGroups.map((group) => ({
      fromId: group.tankNumber,
      toId: currentTankNumber ?? 0,
      direction: "ingreso" as const,
    })),
    ...outgoingGroups.map((group) => ({
      fromId: currentTankNumber ?? 0,
      toId: group.tankNumber,
      direction: "salida" as const,
    })),
  ];

  const visibleConnections = flowDirection
    ? allConnections.filter((connection) => connection.direction === flowDirection)
    : [];
  const visibleTankIds = new Set(
    visibleConnections.flatMap(({ fromId, toId }) => [fromId, toId]),
  );
  const quantityByTank = new Map<number, number>();
  if (flowDirection === "ingreso") {
    if (incomingGroups.length > 0 && currentTankNumber != null) {
      quantityByTank.set(
        currentTankNumber,
        incomingGroups.reduce((total, group) => total + group.quantity, 0),
      );
    }
    for (const group of incomingGroups) {
      quantityByTank.set(group.tankNumber, group.quantity);
    }
  } else if (flowDirection === "salida") {
    if (outgoingGroups.length > 0 && currentTankNumber != null) {
      quantityByTank.set(
        currentTankNumber,
        outgoingGroups.reduce((total, group) => total + group.quantity, 0),
      );
    }
    for (const group of outgoingGroups) {
      quantityByTank.set(group.tankNumber, group.quantity);
    }
  }
  const activeBatchByTankId = getActiveBatchByTankId(batches);

  const hasAnyMovement =
    incomingGroups.length > 0 ||
    outgoingGroups.length > 0 ||
    otherMovements.length > 0;

  const isIngreso = flowDirection === "ingreso";
  const selectedTotal = isIngreso
    ? incomingGroups.reduce((total, group) => total + group.quantity, 0)
    : outgoingGroups.reduce((total, group) => total + group.quantity, 0);
  const selectedTankCount = isIngreso
    ? incomingGroups.length
    : outgoingGroups.length;
  const hasDirectionData = isIngreso
    ? incomingGroups.length > 0
    : outgoingGroups.length > 0 || otherMovements.length > 0;

  const selectedBatchStatus = selectedBatch
    ? selectedBatch.batchesStatus === BatchStatus.ACTIVE
      ? "Lote activo"
      : "Lote cosechado"
    : "Todos los lotes del tanque";
  const selectedBatchSubtitle = selectedBatch
    ? `${selectedBatchStatus} · ${formatQuantity(selectedBatch.initialQuantity)} org.`
    : selectedBatchStatus;

  function handleBatchSelect(batchId: string | null) {
    if (!id) return;

    setChosenBatch({ tankId: id, batchId });
    setUserFlowChoice(null);
    setShowBatchPicker(false);
  }

  const currentDaysInCulture = getDaysInCulture(
    currentTank ? activeBatchByTankId.get(currentTank.id)?.stockingDate : null,
  );
  const currentQuantity = currentTank
    ? activeBatchByTankId.get(currentTank.id)?.currentQuantity
    : undefined;
  const showSkeletons = !hasLoaded;
  const hasNoTanks = !showSkeletons && !loadError && tanks.length === 0;

  const setTankPosition =
    (tankNumber: number) =>
    ({ nativeEvent }: { nativeEvent: { layout: TankPosition } }) => {
      setTankPositions((positions) => ({
        ...positions,
        [tankNumber]: nativeEvent.layout,
      }));
    };

  return (
    <ScreenLayout
      title="Mapa de traslados"
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-10 pt-2">
        {hasNoTanks && (
          <EmptyState
            icon="water-off"
            title="No hay tanques registrados"
            description="Registra un tanque para ver aquí su mapa de traslados."
          />
        )}

        {!showSkeletons && currentTank && (
          <View className="mb-3 flex-row items-center gap-2.5 rounded-xl border border-border bg-backgroundElement px-3 py-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
            <View className="h-9 w-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 dark:border-primary-dark/25 dark:bg-primary-dark/15">
              <MaterialCommunityIcons name="water" size={18} color={theme.primary} />
            </View>

            <View className="flex-1">
              <View className="flex-row items-baseline gap-1.5">
                <Text className="text-sm font-bold text-text dark:text-text-dark">
                  Tanque {currentTank.tankNumber}
                </Text>
                <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                  {TANK_STATUS_LABELS[currentTank.tankStatus as TankStatus] ??
                    String(currentTank.tankStatus)}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                className="text-[11px] text-textSecondary dark:text-textSecondary-dark"
              >
                {currentQuantity !== undefined
                  ? `${formatQuantity(currentQuantity)} organismos`
                  : "Sin lote activo"}
                {currentDaysInCulture !== null
                  ? ` · ${currentDaysInCulture} ${currentDaysInCulture === 1 ? "día" : "días"} de cultivo`
                  : ""}
              </Text>
            </View>

            <View className="rounded-full bg-primary/10 px-2 py-0.5 dark:bg-primary-dark/10">
              <Text className="text-[10px] font-semibold text-primary dark:text-primary-dark">
                Actual
              </Text>
            </View>
          </View>
        )}

        {!showSkeletons && !hasNoTanks && (
          <View className="mb-3">
            <Text className="mb-1.5 text-[10px] font-semibold uppercase tracking-[1.5px] text-textSecondary dark:text-textSecondary-dark">
              Movimientos de
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cambiar lote del historial"
              onPress={() => setShowBatchPicker(true)}
              className="flex-row items-center justify-between rounded-xl border border-border bg-backgroundElement px-3 py-2 dark:border-border-dark dark:bg-backgroundElement-dark"
            >
              <View className="flex-1 flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="layers-outline"
                  size={16}
                  color={theme.primary}
                />
                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-xs font-semibold text-text dark:text-text-dark"
                  >
                    {selectedBatch ? getBatchLabel(selectedBatch) : "Histórico completo"}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-[10px] text-textSecondary dark:text-textSecondary-dark"
                  >
                    {selectedBatchSubtitle}
                  </Text>
                </View>
              </View>
              <MaterialCommunityIcons
                name="chevron-down"
                size={16}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          </View>
        )}

        {!showSkeletons && (
          <View className="mb-3">
            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-[10px] font-semibold uppercase tracking-[1.5px] text-textSecondary dark:text-textSecondary-dark">
                Ver traslados
              </Text>
              {flowDirection && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Limpiar filtro de traslados"
                  hitSlop={8}
                  onPress={() => setFlowDirection(null)}
                >
                  <Text className="text-[11px] font-semibold text-primary dark:text-primary-dark">
                    Limpiar
                  </Text>
                </Pressable>
              )}
            </View>

            <View className="flex-row gap-2">
              {(["ingreso", "salida"] as const).map((direction) => {
                const isSelected = flowDirection === direction;
                const isEnabled = direction === "ingreso" ? hasIngreso : hasSalida;
                const count =
                  direction === "ingreso" ? incomingGroups.length : outgoingGroups.length;
                const icon = direction === "ingreso" ? "arrow-down-left" : "arrow-up-right";
                const label = direction === "ingreso" ? "Ingreso" : "Salida";

                return (
                  <Pressable
                    key={direction}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: !isEnabled }}
                    disabled={!isEnabled}
                    className={cn(
                      "flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border px-3 py-2",
                      isSelected
                        ? "border-primary bg-primary dark:border-primary-dark dark:bg-primary-dark"
                        : "border-border bg-backgroundElement dark:border-border-dark dark:bg-backgroundElement-dark",
                      !isEnabled && "opacity-40",
                    )}
                    onPress={() => setFlowDirection(isSelected ? null : direction)}
                  >
                    <MaterialCommunityIcons
                      name={icon}
                      size={15}
                      color={isSelected ? theme.primaryForeground : theme.textSecondary}
                    />
                    <Text
                      className={cn(
                        "text-xs font-semibold",
                        isSelected
                          ? "text-primaryForeground dark:text-primaryForeground-dark"
                          : "text-textSecondary dark:text-textSecondary-dark",
                      )}
                    >
                      {label}
                    </Text>
                    {count > 0 && (
                      <View
                        className={cn(
                          "rounded-full px-1.5 py-0.5",
                          isSelected
                            ? "bg-primaryForeground/20 dark:bg-primaryForeground-dark/20"
                            : "bg-textTertiary/15",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-[10px] font-bold",
                            isSelected
                              ? "text-primaryForeground dark:text-primaryForeground-dark"
                              : "text-textSecondary dark:text-textSecondary-dark",
                          )}
                        >
                          {count}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {showSkeletons && (
          <View>
            <View className="mb-3 flex-row items-center gap-2.5 rounded-xl border border-border bg-backgroundElement px-3 py-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <View className="flex-1">
                <Skeleton className="h-4 w-28 rounded-md" />
                <Skeleton className="mt-1 h-3 w-44 rounded-md" />
              </View>
              <Skeleton className="h-4 w-12 rounded-full" />
            </View>

            <View className="mb-3">
              <Skeleton className="mb-1.5 h-3 w-20 rounded-md" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </View>

            <View className="mb-3">
              <Skeleton className="mb-1.5 h-3 w-24 rounded-md" />
              <View className="flex-row gap-2">
                <Skeleton className="h-9 flex-1 rounded-xl" />
                <Skeleton className="h-9 flex-1 rounded-xl" />
              </View>
            </View>

            <View className="flex-row flex-wrap justify-between gap-y-11">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton
                  key={key}
                  className="rounded-full"
                  style={{ width: tankCardSize, height: tankCardSize }}
                />
              ))}
            </View>
          </View>
        )}

        {!showSkeletons && loadError && (
          <View className="mb-5 flex-row items-center justify-center">
            <Text className="text-center text-danger dark:text-danger-dark">
              {loadError}
            </Text>
            <Pressable className="ml-3" onPress={handleRetry}>
              <Text className="font-semibold text-primary dark:text-primary-dark">
                Reintentar
              </Text>
            </Pressable>
          </View>
        )}

        {!hasNoTanks && !showSkeletons && !loadError && !hasAnyMovement && (
          <View className="mb-3 flex-row items-center rounded-xl border border-border bg-backgroundElement px-3 py-2 dark:border-border-dark dark:bg-backgroundElement-dark">
            <MaterialCommunityIcons
              name="information-outline"
              size={14}
              color={theme.textTertiary}
            />
            <Text className="ml-2 flex-1 text-[11px] text-textSecondary dark:text-textSecondary-dark">
              {selectedBatchId
                ? "Este lote todavía no tiene traslados registrados."
                : "Este tanque todavía no tiene traslados registrados."}
            </Text>
          </View>
        )}

        {!showSkeletons && !loadError && hasAnyMovement && !flowDirection && (
          <View className="mb-3 flex-row items-center justify-center">
            <MaterialCommunityIcons
              name="gesture-tap"
              size={13}
              color={theme.textTertiary}
            />
            <Text className="ml-1.5 text-center text-[11px] text-textSecondary dark:text-textSecondary-dark">
              Toca <Text className="font-semibold">Ingreso</Text> o{" "}
              <Text className="font-semibold">Salida</Text> para ver el flujo.
            </Text>
          </View>
        )}

        {!showSkeletons && !loadError && flowDirection && !hasDirectionData && (
          <Text className="mb-3 text-center text-[11px] text-textSecondary dark:text-textSecondary-dark">
            {`No hay transferencias de ${isIngreso ? "entrada" : "salida"} para este tanque.`}
          </Text>
        )}

        {!showSkeletons && visibleConnections.length > 0 && (
          <View className="mb-3 items-center">
            <View className="flex-row flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
              <View className="h-1 w-4 rounded-full bg-primary dark:bg-primary-dark" />
              <Text className="text-[11px] font-semibold text-text dark:text-text-dark">
                {formatQuantity(selectedTotal)} org.
              </Text>
              <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                {isIngreso ? "desde" : "hacia"} {selectedTankCount}{" "}
                {selectedTankCount === 1 ? "tanque" : "tanques"}
              </Text>
              <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                ·
              </Text>
              <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                {isIngreso ? "entra al tanque actual" : "sale del tanque actual"}
              </Text>
            </View>

            {flowDirection === "salida" && otherMovements.length > 0 && (
              <Text className="mt-0.5 text-center text-[10px] text-textTertiary dark:text-textTertiary-dark">
                Otros:{" "}
                {otherMovements
                  .map(
                    (group) =>
                      `${OTHER_MOVEMENT_LABELS[group.movementType] ?? group.movementType} ${formatQuantity(group.quantity)}`,
                  )
                  .join(" · ")}
              </Text>
            )}
          </View>
        )}

        {!showSkeletons && tanks.length > 0 && (
          <View className="relative">
            <TankFlowOverlay
              tankPositions={tankPositions}
              visibleConnections={visibleConnections}
              flowProgress={flowProgress}
              reducedMotion={reducedMotion}
            />

            <View className="flex-row flex-wrap justify-between gap-y-11">
              {tanks.map((tank) => {
                const isConnected =
                  !flowDirection ||
                  tank.id === id ||
                  visibleTankIds.has(tank.tankNumber);
                const isSelectedTank = tank.id === id;
                const quantity = quantityByTank.get(tank.tankNumber);
                return (
                  <View
                    key={tank.id}
                    style={{ width: tankCardSize, height: tankCardSize }}
                    onLayout={setTankPosition(tank.tankNumber)}
                    className={cn(
                      isConnected ? "opacity-100" : "opacity-30",
                    )}
                  >
                    <TankCard
                      size={tankCardSize}
                      highlighted={isSelectedTank}
                      shape="circle"
                      tankNumber={tank.tankNumber}
                      tankStatus={tank.tankStatus ?? TankStatus.EMPTY}
                      currentQuantity={activeBatchByTankId.get(tank.id)?.currentQuantity}
                      onPress={
                        isSelectedTank
                          ? undefined
                          : () =>
                              router.push({
                                pathname: "/tanks/[id]/edit",
                                params: { id: tank.id },
                              })
                      }
                    />
                    {flowDirection && quantity !== undefined && (
                      <Text className="absolute -bottom-6 w-full text-center text-[11px] font-semibold text-primary dark:text-primary-dark">
                        {formatQuantity(quantity)} org.
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        <BatchScopePicker
          visible={showBatchPicker}
          batches={tankBatches}
          selectedBatchId={selectedBatchId}
          activeBatchId={activeTankBatch?.id ?? null}
          onSelect={handleBatchSelect}
          onClose={() => setShowBatchPicker(false)}
        />
      </View>
    </ScreenLayout>
  );
}

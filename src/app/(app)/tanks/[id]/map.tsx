import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { useTankBatches } from "@/features/batches/hooks/use-batches";
import {
  getActiveBatchByTankId,
  getDefaultTankBatch,
  getTankBatches,
} from "@/features/batches/utils/batch.utils";
import BatchScopePicker from "@/features/tank-movements/components/batch-scope-picker";
import { useTankMovements } from "@/features/tank-movements/hooks/use-tank-movements";
import {
  MovementType,
  type OtherTankMovementGroup,
  type TankMovement,
  type TankMovementGroup,
} from "@/features/tank-movements/types/tank-movement";
import { getMovementBatchIdForTank } from "@/features/tank-movements/utils/movement-batch";
import TankCard, {
  getTankMapNodeSize,
  TANK_MAP_MAX_WIDTH,
} from "@/features/tanks/components/tank-card";
import TankFlowOverlay, {
  type TankConnection,
} from "@/features/tanks/components/tank-flow-overlay";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import { TankStatus, type Tank, type TankPosition } from "@/features/tanks/types/tank";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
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

interface InspectedConnection {
  tank: Tank;
  direction: FlowDirection;
  group: TankMovementGroup;
}

export default function MapDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const toast = useToast();
  const tankNodeSize = getTankMapNodeSize(width);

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
  } = useTankBatches(id);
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
  const [inspectedConnection, setInspectedConnection] =
    useState<InspectedConnection | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadError = tanksError ?? batchesError ?? movementsError;
  const hasLoaded = tanksLoaded && batchesLoaded && (!id || movementsLoaded);
  const flowProgress = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  const sortedTanks = useMemo(
    () => [...tanks].sort((a, b) => a.tankNumber - b.tankNumber),
    [tanks],
  );
  const currentTank = sortedTanks.find((tank) => tank.id === id);

  const [chosenBatch, setChosenBatch] = useState<{
    tankId: string;
    batchId: string | null;
  } | null>(null);
  const [showBatchPicker, setShowBatchPicker] = useState(false);

  const tankBatches = useMemo(() => getTankBatches(batches, id), [batches, id]);
  const activeTankBatch = useMemo(() => {
    if (!currentTank) return undefined;
    if (currentTank.activeBatch !== undefined) {
      return currentTank.activeBatch ?? undefined;
    }
    return getActiveBatchByTankId(batches).get(currentTank.id);
  }, [batches, currentTank]);
  const defaultBatch = useMemo(() => getDefaultTankBatch(batches, id), [batches, id]);
  const selectedBatchId =
    chosenBatch && chosenBatch.tankId === id
      ? chosenBatch.batchId
      : activeTankBatch?.id ?? defaultBatch?.id ?? null;
  const selectedBatch = selectedBatchId
    ? tankBatches.find((batch) => batch.id === selectedBatchId) ?? null
    : null;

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

  function handleRetry() {
    void loadData().catch((error) => {
      toast.show({
        message: getErrorMessage(error, "No se pudieron cargar los datos del mapa."),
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

  const activeGroupByTankNumber = useMemo(() => {
    const map = new Map<number, TankMovementGroup>();
    const list = flowDirection === "ingreso" ? incomingGroups : outgoingGroups;
    for (const group of list) {
      map.set(group.tankNumber, group);
    }
    return map;
  }, [flowDirection, incomingGroups, outgoingGroups]);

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

  function handleBatchSelect(batchId: string | null) {
    if (!id) return;
    setChosenBatch({ tankId: id, batchId });
    setUserFlowChoice(null);
    setShowBatchPicker(false);
  }

  function handleTankPress(tank: Tank) {
    if (tank.id === id || !flowDirection) return;

    const connectedGroup = activeGroupByTankNumber.get(tank.tankNumber);
    if (!connectedGroup) return;

    setInspectedConnection({
      tank,
      direction: flowDirection,
      group: connectedGroup,
    });
  }

  const showSkeletons = !hasLoaded;
  const hasNoTanks = !showSkeletons && !loadError && sortedTanks.length === 0;

  const setTankPosition =
    (tankNumber: number, columnIndex: number) =>
    ({ nativeEvent }: { nativeEvent: { layout: TankPosition } }) => {
      const { x, y, width: cellWidth } = nativeEvent.layout;
      const nodeX = columnIndex === 0 ? x : x + cellWidth - tankNodeSize;
      const nextLayout: TankPosition = {
        x: nodeX,
        y,
        width: tankNodeSize,
        height: tankNodeSize,
      };
      setTankPositions((positions) => {
        const prev = positions[tankNumber];
        if (
          prev &&
          Math.abs(prev.x - nextLayout.x) < 0.5 &&
          Math.abs(prev.y - nextLayout.y) < 0.5 &&
          Math.abs(prev.width - nextLayout.width) < 0.5 &&
          Math.abs(prev.height - nextLayout.height) < 0.5
        ) {
          return positions;
        }
        return {
          ...positions,
          [tankNumber]: nextLayout,
        };
      });
    };

  const batchButtonLabel = selectedBatch
    ? new Date(selectedBatch.stockingDate).toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
      })
    : "Todos";

  const headerRight =
    !showSkeletons && !hasNoTanks ? (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Cambiar lote del mapa"
        activeOpacity={0.75}
        onPress={() => setShowBatchPicker(true)}
        className="flex-row items-center gap-1.5 rounded-full bg-backgroundSelected/80 px-3 py-1.5 dark:bg-backgroundElement-dark"
      >
        <MaterialCommunityIcons
          name="layers-outline"
          size={15}
          color={theme.primary}
        />
        <Text className="text-xs font-semibold text-text dark:text-text-dark">
          {batchButtonLabel}
        </Text>
        <MaterialCommunityIcons
          name="chevron-down"
          size={14}
          color={theme.textTertiary}
        />
      </TouchableOpacity>
    ) : undefined;

  const pageTitle = currentTank
    ? `Traslados · T-${String(currentTank.tankNumber).padStart(2, "0")}`
    : "Traslados";

  return (
    <ScreenLayout
      title={pageTitle}
      headerRight={headerRight}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-10 pt-1">
        {hasNoTanks && (
          <EmptyState
            icon="water-off"
            title="No hay tanques registrados"
            description="Registra un tanque para ver aquí su mapa de traslados."
          />
        )}

        {/* ── Control segmentado único: Ingreso | Salida ── */}
        {!showSkeletons && !hasNoTanks && (
          <View
            style={{
              borderColor: isDark ? theme.border : "rgba(15, 23, 42, 0.05)",
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: isDark ? 0 : 0.04,
              shadowRadius: 8,
              elevation: isDark ? 0 : 1,
            }}
            className="mb-3 flex-row rounded-2xl border bg-backgroundElement p-1 dark:bg-backgroundElement-dark"
          >
            {(["ingreso", "salida"] as const).map((direction) => {
              const isSelected = flowDirection === direction;
              const isEnabled = direction === "ingreso" ? hasIngreso : hasSalida;
              const count =
                direction === "ingreso"
                  ? incomingGroups.length
                  : outgoingGroups.length;
              const icon =
                direction === "ingreso" ? "arrow-down-left" : "arrow-up-right";
              const label = direction === "ingreso" ? "Ingreso" : "Salida";

              return (
                <Pressable
                  key={direction}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected, disabled: !isEnabled }}
                  disabled={!isEnabled}
                  onPress={() => setFlowDirection(isSelected ? null : direction)}
                  className={cn(
                    "flex-1 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5",
                    isSelected
                      ? "bg-primary dark:bg-primary-dark"
                      : "bg-transparent",
                    !isEnabled && "opacity-35",
                  )}
                >
                  <MaterialCommunityIcons
                    name={icon}
                    size={15}
                    color={
                      isSelected ? theme.primaryForeground : theme.textSecondary
                    }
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
                    <Text
                      className={cn(
                        "text-[11px] font-semibold",
                        isSelected
                          ? "text-primaryForeground/80 dark:text-primaryForeground-dark/80"
                          : "text-textTertiary dark:text-textTertiary-dark",
                      )}
                    >
                      · {count}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        {/* ── Línea única de contexto debajo del selector ── */}
        {!showSkeletons && !loadError && !hasNoTanks && (
          <View className="mb-5 items-center">
            {!hasAnyMovement ? (
              <Text className="text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                {selectedBatchId
                  ? "Este lote aún no tiene traslados registrados."
                  : "Este tanque aún no tiene traslados registrados."}
              </Text>
            ) : visibleConnections.length > 0 ? (
              <View className="items-center">
                <Text className="text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  <Text className="font-semibold text-text dark:text-text-dark">
                    {formatQuantity(selectedTotal)} org.
                  </Text>{" "}
                  {isIngreso ? "desde" : "hacia"} {selectedTankCount}{" "}
                  {selectedTankCount === 1 ? "tanque" : "tanques"}
                  {" · "}
                  <Text className="text-textTertiary dark:text-textTertiary-dark">
                    Toca un tanque para ver detalle
                  </Text>
                </Text>

                {flowDirection === "salida" && otherMovements.length > 0 && (
                  <Text className="mt-0.5 text-center text-[11px] text-textTertiary dark:text-textTertiary-dark">
                    {otherMovements
                      .map(
                        (group) =>
                          `${OTHER_MOVEMENT_LABELS[group.movementType] ?? group.movementType}: ${formatQuantity(group.quantity)}`,
                      )
                      .join(" · ")}
                  </Text>
                )}
              </View>
            ) : flowDirection === "salida" && otherMovements.length > 0 ? (
              <Text className="text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                Sin traslados entre tanques ·{" "}
                {otherMovements
                  .map(
                    (group) =>
                      `${OTHER_MOVEMENT_LABELS[group.movementType] ?? group.movementType} ${formatQuantity(group.quantity)}`,
                  )
                  .join(" · ")}
              </Text>
            ) : (
              <Text className="text-center text-xs text-textTertiary dark:text-textTertiary-dark">
                Selecciona Ingreso o Salida para ver las rutas.
              </Text>
            )}
          </View>
        )}

        {/* ── Skeletons ── */}
        {showSkeletons && (
          <View>
            <Skeleton className="mb-5 h-11 w-full rounded-2xl" />
            <View
              style={{ maxWidth: TANK_MAP_MAX_WIDTH }}
              className="mx-auto w-full flex-row flex-wrap gap-y-14"
            >
              {[0, 1, 2, 3].map((key) => (
                <View
                  key={key}
                  className={cn(
                    "w-1/2",
                    key % 2 === 0 ? "items-start" : "items-end",
                  )}
                >
                  <Skeleton
                    style={{
                      width: tankNodeSize,
                      height: tankNodeSize,
                      borderRadius: tankNodeSize / 2,
                    }}
                  />
                </View>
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

        {/* ── Mapa de nodos circulares + tuberías animadas ── */}
        {!showSkeletons && sortedTanks.length > 0 && (
          <View
            style={{ maxWidth: TANK_MAP_MAX_WIDTH }}
            className="relative mx-auto w-full"
          >
            <TankFlowOverlay
              tankPositions={tankPositions}
              visibleConnections={visibleConnections}
              flowProgress={flowProgress}
              reducedMotion={reducedMotion}
            />

            <View className="flex-row flex-wrap gap-y-14">
              {sortedTanks.map((tank, index) => {
                const columnIndex = index % 2;
                const isConnected =
                  !flowDirection ||
                  tank.id === id ||
                  visibleTankIds.has(tank.tankNumber);
                const isSelectedTank = tank.id === id;
                const hasConnectionDetail =
                  !isSelectedTank &&
                  flowDirection !== null &&
                  activeGroupByTankNumber.has(tank.tankNumber);
                const quantity = quantityByTank.get(tank.tankNumber);

                return (
                  <View
                    key={tank.id}
                    onLayout={setTankPosition(tank.tankNumber, columnIndex)}
                    className={cn(
                      "w-1/2",
                      columnIndex === 0 ? "items-start" : "items-end",
                      isConnected ? "opacity-100" : "opacity-25",
                    )}
                  >
                    <View
                      style={{ width: tankNodeSize, height: tankNodeSize }}
                      className="relative"
                    >
                      <TankCard
                        size={tankNodeSize}
                        highlighted={isSelectedTank}
                        shape="circle"
                        tankNumber={tank.tankNumber}
                        tankStatus={tank.tankStatus ?? TankStatus.EMPTY}
                        currentQuantity={tank.activeBatch?.currentQuantity}
                        onPress={
                          hasConnectionDetail
                            ? () => handleTankPress(tank)
                            : undefined
                        }
                      />
                      {flowDirection && quantity !== undefined && (
                        <View className="absolute -bottom-7 -left-3 -right-3 items-center">
                          <View className="rounded-full bg-primary/10 px-2.5 py-0.5 dark:bg-primary-dark/15">
                            <Text
                              maxFontSizeMultiplier={1.1}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                              className="text-[11px] font-semibold tabular-nums text-primary dark:text-primary-dark"
                            >
                              {isSelectedTank
                                ? `${isIngreso ? "+" : "−"}${formatQuantity(quantity)}`
                                : `${formatQuantity(quantity)} org.`}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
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

        {/* ── Bottom Sheet: Detalle de traslados con el tanque tocado ── */}
        <Modal
          visible={inspectedConnection !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setInspectedConnection(null)}
        >
          <View className="flex-1 justify-end bg-black/50">
            <Pressable
              className="absolute inset-0"
              onPress={() => setInspectedConnection(null)}
            />
            {inspectedConnection && (
              <View className="max-h-[75%] rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
                <View className="mb-4 items-center">
                  <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
                </View>

                <View className="mb-4 flex-row items-center justify-between">
                  <View>
                    <Text className="text-base font-bold text-text dark:text-text-dark">
                      {inspectedConnection.direction === "ingreso"
                        ? `T-${String(inspectedConnection.tank.tankNumber).padStart(2, "0")} → T-${String(currentTank?.tankNumber ?? 0).padStart(2, "0")}`
                        : `T-${String(currentTank?.tankNumber ?? 0).padStart(2, "0")} → T-${String(inspectedConnection.tank.tankNumber).padStart(2, "0")}`}
                    </Text>
                    <Text className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark">
                      Total transferido:{" "}
                      <Text className="font-semibold text-text dark:text-text-dark">
                        {formatQuantity(inspectedConnection.group.quantity)} org.
                      </Text>
                    </Text>
                  </View>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar detalle"
                    hitSlop={8}
                    onPress={() => setInspectedConnection(null)}
                    className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
                  >
                    <MaterialCommunityIcons
                      name="close"
                      size={19}
                      color={theme.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  {[...inspectedConnection.group.movements]
                    .sort(
                      (a, b) =>
                        new Date(b.movementDate).getTime() -
                        new Date(a.movementDate).getTime(),
                    )
                    .map((movement, index) => (
                      <View
                        key={movement.id}
                        className={cn(
                          "flex-row items-center justify-between py-2.5",
                          index > 0 &&
                            "border-t border-border/50 dark:border-border-dark/50",
                        )}
                      >
                        <View className="flex-1 pr-3">
                          <Text className="text-xs font-semibold text-text dark:text-text-dark">
                            {new Date(movement.movementDate).toLocaleDateString(
                              "es-MX",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </Text>
                          <Text className="mt-0.5 text-[11px] text-textSecondary dark:text-textSecondary-dark">
                            {new Date(movement.movementDate).toLocaleTimeString(
                              "es-MX",
                              { hour: "2-digit", minute: "2-digit" },
                            )}
                            {movement.notes?.trim()
                              ? ` · ${movement.notes.trim()}`
                              : ""}
                          </Text>
                        </View>

                        <Text className="text-sm font-bold tabular-nums text-primary dark:text-primary-dark">
                          {formatQuantity(movement.quantity)} org.
                        </Text>
                      </View>
                    ))}
                </ScrollView>
              </View>
            )}
          </View>
        </Modal>
      </View>
    </ScreenLayout>
  );
}

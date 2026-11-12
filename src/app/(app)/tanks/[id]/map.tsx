import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Card from "@/core/components/ui/card";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { getErrorMessage } from "@/core/utils/errors";
import { useBatch } from "@/features/batches/contexts/BatchContext";
import { getActiveBatchByTankId } from "@/features/batches/utils/batch.utils";
import { useTankMovement } from "@/features/tank-movements/contexts/TankMovementContext";
import { MovementType } from "@/features/tank-movements/types/tank-movement";
import TankCard, { getTankCardSize } from "@/features/tanks/components/tank-card";
import TankFlowOverlay, {
  type TankConnection,
} from "@/features/tanks/components/tank-flow-overlay";
import { useTank } from "@/features/tanks/contexts/TankContext";
import { TANK_STATUS_LABELS } from "@/features/tanks/constants/tank.constants";
import { TankStatus, type TankPosition } from "@/features/tanks/types/tank";
import { getDaysInCulture } from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  useAnimatedProps,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";

type FlowDirection = "ingreso" | "salida";

const OTHER_MOVEMENT_LABELS: Record<string, string> = {
  [MovementType.SALE]: "Ventas",
  [MovementType.MORTALITY]: "Mortandad",
  [MovementType.TRANSFER]: "Transferencias",
};

function formatQuantity(value: number) {
  return value.toLocaleString("es-MX");
}

export default function MapDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const toast = useToast();
  const router = useRouter();
  const tankCardSize = getTankCardSize(width);
  const { tanks, fetchTanks } = useTank();
  const { batches, fetchBatches } = useBatch();
  const { tankMovements, fetchTankMovements } = useTankMovement();
  const [tankPositions, setTankPositions] = useState<Record<number, TankPosition>>({});
  const [flowDirection, setFlowDirection] = useState<FlowDirection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const flowOffset = useSharedValue(0);

  const currentTank = tanks.find((tank) => tank.id === id);

  const loadData = useCallback(() => {
    setLoadError(null);
    return Promise.all([
      fetchTanks(),
      fetchBatches(),
      id ? fetchTankMovements(id) : Promise.resolve(),
    ]);
  }, [fetchTanks, fetchBatches, fetchTankMovements, id]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      void loadData()
        .catch((error) => {
          if (isActive) {
            setLoadError(
              getErrorMessage(error, "No se pudieron cargar los datos del mapa."),
            );
          }
        })
        .finally(() => {
          if (isActive) setHasLoaded(true);
        });

      return () => {
        isActive = false;
      };
    }, [loadData]),
  );

  function handleRetry() {
    void loadData().catch((error) => {
      const message = getErrorMessage(error, "No se pudieron cargar los datos del mapa.");
      setLoadError(message);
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
    flowOffset.value = (flowOffset.value + elapsedMilliseconds * 0.009) % 20;
  }, false);

  useEffect(() => {
    flowFrame.setActive(flowDirection !== null);
  }, [flowDirection, flowFrame]);

  const animatedFlowProps = useAnimatedProps(() => ({
    strokeDashoffset: flowDirection === "ingreso"
      ? flowOffset.value
      : -flowOffset.value,
  }));
  const animatedTrunkFlowProps = useAnimatedProps(() => ({
    strokeDashoffset: flowDirection === "ingreso"
      ? flowOffset.value
      : -flowOffset.value,
  }));

  const allConnections: TankConnection[] = [
    ...(tankMovements?.incoming.fromTanks.map((group) => ({
        fromId: group.tankNumber,
        toId: tankMovements.tank.tankNumber,
        direction: "ingreso" as const,
      })) ?? []),
    ...(tankMovements?.outgoing.toTanks.map((group) => ({
        fromId: tankMovements.tank.tankNumber,
        toId: group.tankNumber,
        direction: "salida" as const,
      })) ?? []),
  ];

  const visibleConnections = flowDirection
    ? allConnections.filter((connection) => connection.direction === flowDirection)
    : [];
  const animatedUpperSpineFlowProps = useAnimatedProps(() => ({
    strokeDashoffset: flowDirection === "ingreso"
      ? -flowOffset.value
      : flowOffset.value,
  }));
  const animatedLowerSpineFlowProps = useAnimatedProps(() => ({
    strokeDashoffset: flowDirection === "ingreso"
      ? flowOffset.value
      : -flowOffset.value,
  }));
  const visibleTankIds = new Set(
    visibleConnections.flatMap(({ fromId, toId }) => [fromId, toId]),
  );
  const quantityByTank = new Map<number, number>();
  if (flowDirection === "ingreso" && tankMovements) {
    if (tankMovements.incoming.fromTanks.length > 0) {
      quantityByTank.set(
        tankMovements.tank.tankNumber,
        tankMovements.incoming.totalQuantity,
      );
    }
    for (const group of tankMovements.incoming.fromTanks) {
      quantityByTank.set(group.tankNumber, group.quantity);
    }
  } else if (flowDirection === "salida" && tankMovements) {
    if (tankMovements.outgoing.toTanks.length > 0) {
      quantityByTank.set(
        tankMovements.tank.tankNumber,
        tankMovements.outgoing.toTanks.reduce(
          (total, group) => total + group.quantity,
          0,
        ),
      );
    }
    for (const group of tankMovements.outgoing.toTanks) {
      quantityByTank.set(group.tankNumber, group.quantity);
    }
  }
  const activeBatchByTankId = getActiveBatchByTankId(batches);

  const incomingGroups = tankMovements?.incoming.fromTanks ?? [];
  const outgoingGroups = tankMovements?.outgoing.toTanks ?? [];
  const otherMovements = tankMovements?.outgoing.otherMovements ?? [];
  const hasAnyMovement =
    incomingGroups.length > 0 ||
    outgoingGroups.length > 0 ||
    otherMovements.length > 0;

  const isIngreso = flowDirection === "ingreso";
  const selectedTotal = isIngreso
    ? tankMovements?.incoming.totalQuantity ?? 0
    : outgoingGroups.reduce((total, group) => total + group.quantity, 0);
  const selectedTankCount = isIngreso
    ? incomingGroups.length
    : outgoingGroups.length;
  const hasDirectionData = isIngreso
    ? incomingGroups.length > 0
    : outgoingGroups.length > 0 || otherMovements.length > 0;

  const hasIngreso = incomingGroups.length > 0;
  const hasSalida = outgoingGroups.length > 0 || otherMovements.length > 0;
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
            <View className="h-9 w-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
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
                        ? "border-primary bg-primary"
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
                          ? "text-primaryForeground"
                          : "text-textSecondary dark:text-textSecondary-dark",
                      )}
                    >
                      {label}
                    </Text>
                    {count > 0 && (
                      <View
                        className={cn(
                          "rounded-full px-1.5 py-0.5",
                          isSelected ? "bg-primaryForeground/25" : "bg-textTertiary/15",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-[10px] font-bold",
                            isSelected
                              ? "text-primaryForeground"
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
              Este tanque todavía no tiene traslados registrados.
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
          <View className="mb-4 flex-row items-center justify-center gap-2">
            <View className="flex-row items-center gap-1.5">
              <View className="h-1 w-4 rounded-full bg-primary" />
              <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                Ruta del flujo
              </Text>
            </View>
            <Text className="text-textTertiary dark:text-textTertiary-dark">·</Text>
            <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
              {isIngreso ? "entra al tanque actual" : "sale del tanque actual"}
            </Text>
          </View>
        )}

        {!showSkeletons && tanks.length > 0 && (
          <View className="relative">
            <TankFlowOverlay
              tankPositions={tankPositions}
              visibleConnections={visibleConnections}
              animatedFlowProps={animatedFlowProps}
              animatedTrunkFlowProps={animatedTrunkFlowProps}
              animatedUpperSpineFlowProps={animatedUpperSpineFlowProps}
              animatedLowerSpineFlowProps={animatedLowerSpineFlowProps}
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
                                pathname: "/tanks/[id]/map",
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

        {!showSkeletons && !loadError && flowDirection && hasDirectionData && (
          <Card className="mb-4 mt-1 p-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2.5">
                <View className="h-8 w-8 items-center justify-center rounded-full bg-primary/10 dark:bg-primary-dark/10">
                  <MaterialCommunityIcons
                    name={isIngreso ? "arrow-down-left" : "arrow-up-right"}
                    size={17}
                    color={theme.primary}
                  />
                </View>
                <View>
                  <Text className="text-[10px] font-semibold uppercase tracking-wide text-textSecondary dark:text-textSecondary-dark">
                    {isIngreso ? "Total ingresado" : "Total transferido"}
                  </Text>
                  <Text className="text-base font-bold tracking-tight text-text dark:text-text-dark">
                    {formatQuantity(selectedTotal)}{" "}
                    <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                      organismos
                    </Text>
                  </Text>
                </View>
              </View>

              <Text className="text-[11px] text-textSecondary dark:text-textSecondary-dark">
                {selectedTankCount} {selectedTankCount === 1 ? "tanque" : "tanques"}
              </Text>
            </View>

            {flowDirection === "salida" && otherMovements.length > 0 && (
              <View className="mt-2.5 flex-row flex-wrap gap-1.5 border-t border-border pt-2.5 dark:border-border-dark">
                {otherMovements.map((group) => (
                  <View
                    key={group.movementType}
                    className="flex-row items-center rounded-full bg-backgroundSelected px-2 py-0.5 dark:bg-backgroundSelected-dark"
                  >
                    <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                      {OTHER_MOVEMENT_LABELS[group.movementType] ?? group.movementType}
                    </Text>
                    <Text className="ml-1 text-[11px] font-bold text-text dark:text-text-dark">
                      {formatQuantity(group.quantity)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        )}
      </View>
    </ScreenLayout>
  );
}

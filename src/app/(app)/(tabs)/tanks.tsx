import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import SectionHeader from "@/core/components/ui/section-header";
import Skeleton from "@/core/components/ui/skeleton";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { useBatch } from "@/features/batches/contexts/BatchContext";
import { getActiveBatchByTankId } from "@/features/batches/utils/batch.utils";
import TankCard, { getTankCardSize } from "@/features/tanks/components/tank-card";
import { useTank } from "@/features/tanks/contexts/TankContext";
import { TankStatus, type Tank } from "@/features/tanks/types/tank";
import {
  computeTankKpis,
  groupTanksByStatus,
  sortTanks,
  type TankSortOption,
} from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useEffect, useCallback, useState, useMemo } from "react";
import { Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

type TankFilter = TankStatus | "todos";

const TANK_SUMMARY_ITEMS: {
  status: TankFilter;
  label: string;
}[] = [
  { status: "todos", label: "Todos" },
  { status: TankStatus.ACTIVE, label: "Activos" },
  { status: TankStatus.EMPTY, label: "Vacíos" },
  { status: TankStatus.MAINTENANCE, label: "Mantenimiento" },
];

const TANK_SORT_ITEMS: { value: TankSortOption; label: string }[] = [
  { value: "numero", label: "Número" },
  { value: "poblacion", label: "Cantidad" },
  { value: "siembra", label: "Siembra" },
];

function TankCardSkeleton({ size }: { size: number }) {
  return (
    <View style={{ width: size }}>
      <Skeleton
        className="w-full rounded-2xl"
        style={{ height: Math.round(size * 0.95) }}
      />
    </View>
  );
}

export default function TanksScreen() {
  const theme = useTheme();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tankCardSize = getTankCardSize(width);
  const router = useRouter();

  const { tanks, isLoading, error: tanksError, fetchTanks } = useTank();
  const { batches, fetchBatches } = useBatch();
  const [hasLoaded, setHasLoaded] = useState(tanks.length > 0);
  const [hasBatchesLoaded, setHasBatchesLoaded] = useState(batches.length > 0);

  useEffect(() => {
    let active = true;
    void fetchTanks().finally(() => {
      if (active) setHasLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [fetchTanks]);

  useEffect(() => {
    let active = true;
    void fetchBatches()
      .catch((error) => {
        toast.show({
          message: getErrorMessage(error, "No se pudieron cargar los lotes."),
          type: "error",
        });
      })
      .finally(() => {
        if (active) setHasBatchesLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [fetchBatches, toast]);

  const activeBatchByTankId = useMemo(() => getActiveBatchByTankId(batches), [batches]);

  const [tankFilter, setTankFilter] = useState<TankFilter>("todos");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<TankSortOption>("numero");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const showSkeletons =
    !(hasLoaded && hasBatchesLoaded) || (isLoading && tanks.length === 0);

  const kpis = computeTankKpis(tanks, activeBatchByTankId);

  const normalizedSearch = search.trim();
  const searchFiltered = normalizedSearch
    ? tanks.filter((tank) => String(tank.tankNumber).includes(normalizedSearch))
    : tanks;
  const statusFiltered =
    tankFilter === "todos"
      ? searchFiltered
      : searchFiltered.filter((tank) => tank.tankStatus === tankFilter);
  const sortedTanks = sortTanks(statusFiltered, sortBy, activeBatchByTankId);
  const sections =
    tankFilter === "todos" ? groupTanksByStatus(sortedTanks) : [];

  const noSearchResults =
    !showSkeletons &&
    !isLoading &&
    tanks.length > 0 &&
    normalizedSearch.length > 0 &&
    searchFiltered.length === 0;
  const noFilterResults =
    !showSkeletons &&
    !isLoading &&
    tanks.length > 0 &&
    !noSearchResults &&
    statusFiltered.length === 0;

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([fetchTanks(), fetchBatches()]);
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudieron actualizar los datos."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  function cycleSort() {
    const currentIndex = TANK_SORT_ITEMS.findIndex((item) => item.value === sortBy);
    const nextIndex = (currentIndex + 1) % TANK_SORT_ITEMS.length;
    setSortBy(TANK_SORT_ITEMS[nextIndex].value);
  }

  const openTank = useCallback(
    (tankId: string) => {
      router.push({
        pathname: "/tanks/[id]/edit",
        params: { id: tankId },
      });
    },
    [router],
  );

  function renderGrid(list: Tank[]) {
    return (
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {list.map((tank) => {
          const batch = activeBatchByTankId.get(tank.id);
          return (
            <Animated.View
              key={tank.id}
              entering={FadeIn.duration(160)}
            >
              <TankCard
                size={tankCardSize}
                tankNumber={tank.tankNumber}
                tankStatus={tank.tankStatus}
                currentQuantity={batch?.currentQuantity}
                initialQuantity={batch?.initialQuantity}
                stockingDate={batch?.stockingDate}
                onPress={() => openTank(tank.id)}
              />
            </Animated.View>
          );
        })}
      </View>
    );
  }

  return (
    <View className="flex-1">
      <ScreenLayout
        title="Tanques"
        isScrollable={true}
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
      >
        <View className="pt-1">
          {/* ── Micro KPIs compactos y sobrios (aprovechan el ancho sin sobrecargar) ── */}
          {tanks.length > 0 && (
            <View className="mb-4 flex-row gap-2">
              <View className="flex-1 rounded-xl border border-border bg-backgroundElement p-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
                <Text className="text-[10px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
                  Población
                </Text>
                <Text className="mt-0.5 text-base font-bold tracking-tight text-text dark:text-text-dark">
                  {kpis.organisms.toLocaleString("es-MX")}
                </Text>
              </View>

              <View className="flex-1 rounded-xl border border-border bg-backgroundElement p-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
                <Text className="text-[10px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
                  Activos
                </Text>
                <Text className="mt-0.5 text-base font-bold tracking-tight text-success">
                  {kpis.active} <Text className="text-xs font-normal text-textSecondary dark:text-textSecondary-dark">/ {kpis.total}</Text>
                </Text>
              </View>

              <View className="flex-1 rounded-xl border border-border bg-backgroundElement p-2.5 dark:border-border-dark dark:bg-backgroundElement-dark">
                <Text className="text-[10px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
                  Libres
                </Text>
                <Text className="mt-0.5 text-base font-bold tracking-tight text-textSecondary dark:text-textSecondary-dark">
                  {kpis.empty}
                </Text>
              </View>
            </View>
          )}

          {/* ── Búsqueda y Orden ── */}
          {tanks.length > 0 && (
            <View className="mb-3 flex-row items-center gap-2">
              <View className="flex-1">
                <TextField
                  placeholder="Buscar tanque..."
                  value={search}
                  onChangeText={setSearch}
                  keyboardType="number-pad"
                />
              </View>

              {search.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearch("")}
                  hitSlop={8}
                  className="h-11 w-11 items-center justify-center rounded-xl border border-border bg-backgroundElement dark:border-border-dark dark:bg-backgroundElement-dark"
                >
                  <MaterialCommunityIcons name="close" size={16} color={theme.textSecondary} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cambiar orden"
                onPress={cycleSort}
                className="h-11 flex-row items-center gap-1.5 rounded-xl border border-border bg-backgroundElement px-3 dark:border-border-dark dark:bg-backgroundElement-dark"
              >
                <MaterialCommunityIcons name="sort" size={16} color={theme.textSecondary} />
                <Text className="text-xs font-medium text-text dark:text-text-dark">
                  {TANK_SORT_ITEMS.find((item) => item.value === sortBy)?.label}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Filtros horizontales sobrios ── */}
          {tanks.length > 0 && (
            <View className="mb-4 flex-row flex-wrap gap-1.5">
              {TANK_SUMMARY_ITEMS.map(({ status, label }) => {
                const count =
                  status === "todos"
                    ? tanks.length
                    : tanks.filter((tank) => tank.tankStatus === status).length;
                const isSelected = tankFilter === status;

                return (
                  <TouchableOpacity
                    key={status}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    className={`flex-row items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                      isSelected
                        ? "bg-text/10 dark:bg-white/10"
                        : "bg-transparent"
                    }`}
                    onPress={() => setTankFilter(status)}
                  >
                    <Text
                      className={`text-xs ${
                        isSelected
                          ? "font-semibold text-text dark:text-text-dark"
                          : "font-normal text-textSecondary dark:text-textSecondary-dark"
                      }`}
                    >
                      {label}
                    </Text>
                    <Text
                      className={`text-xs ${
                        isSelected
                          ? "font-semibold text-text dark:text-text-dark"
                          : "text-textTertiary dark:text-textTertiary-dark"
                      }`}
                    >
                      {count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* ── Estados de carga y vacío ── */}
          {showSkeletons && (
            <View>
              {[0, 1].map((section) => (
                <View key={section} className="mb-3">
                  <Skeleton className="mb-2 mt-1 h-4 w-24 rounded-md" />
                  <View className="flex-row flex-wrap justify-between gap-y-3">
                    {[0, 1].map((key) => (
                      <TankCardSkeleton key={key} size={tankCardSize} />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          {!showSkeletons && !isLoading && tanksError && tanks.length === 0 && (
            <EmptyState
              icon="wifi-off"
              title="No se pudieron cargar los tanques"
              description={tanksError}
              actionLabel="Reintentar"
              onAction={() => fetchTanks()}
            />
          )}

          {!showSkeletons && !isLoading && !tanksError && tanks.length === 0 && (
            <EmptyState
              icon="water-off"
              title="No hay tanques registrados"
              description="Usa el botón + para registrar el primero."
            />
          )}

          {noSearchResults && (
            <EmptyState
              icon="magnify-close"
              title={`Sin resultados para «${normalizedSearch}»`}
              actionLabel="Limpiar búsqueda"
              onAction={() => setSearch("")}
            />
          )}

          {noFilterResults && (
            <EmptyState
              icon="water-off"
              title="No hay tanques en este estado"
              actionLabel="Ver todos"
              onAction={() => setTankFilter("todos")}
            />
          )}

          {/* ── Grid minimalista ── */}
          {!showSkeletons &&
            sortedTanks.length > 0 &&
            (tankFilter === "todos" ? (
              sections.map((section) => (
                <View key={section.status} className="mb-3">
                  <SectionHeader
                    title={`${section.label} (${section.tanks.length})`}
                    className="mb-2 mt-1"
                  />
                  {renderGrid(section.tanks)}
                </View>
              ))
            ) : (
              <View>{renderGrid(sortedTanks)}</View>
            ))}

          <View className="h-24" />
        </View>
      </ScreenLayout>
    </View>
  );
}

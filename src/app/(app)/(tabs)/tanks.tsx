import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import TankCard, { getTankCardSize } from "@/features/tanks/components/tank-card";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import { TankStatus, type Tank } from "@/features/tanks/types/tank";
import {
  computeTankKpis,
  sortTanks,
  type TankSortOption,
} from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

type TankFilter = TankStatus | "todos";

const TANK_FILTER_ITEMS: {
  status: TankFilter;
  label: string;
}[] = [
  { status: "todos", label: "Todos" },
  { status: TankStatus.ACTIVE, label: "Activos" },
  { status: TankStatus.EMPTY, label: "Vacíos" },
  { status: TankStatus.MAINTENANCE, label: "Mant." },
];

const TANK_SORT_ITEMS: {
  value: TankSortOption;
  label: string;
  description: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  {
    value: "numero",
    label: "Número",
    description: "Orden numérico ascendente (T-01, T-02…)",
    icon: "sort-numeric-ascending",
  },
  {
    value: "poblacion",
    label: "Población",
    description: "Mayor cantidad de organismos vivos primero",
    icon: "sort-descending",
  },
  {
    value: "siembra",
    label: "Siembra",
    description: "Lotes sembrados más recientemente primero",
    icon: "calendar-clock",
  },
];

function TankCardSkeleton({ size }: { size: number }) {
  return (
    <View style={{ width: size }}>
      <Skeleton className="w-full rounded-2xl" style={{ height: 152 }} />
    </View>
  );
}

export default function TanksScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tankCardSize = getTankCardSize(width);
  const router = useRouter();

  const {
    tanks,
    isLoading,
    error: tanksError,
    fetchTanks,
    isLoaded: hasLoaded,
  } = useTanks();

  const [tankFilter, setTankFilter] = useState<TankFilter>("todos");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<TankSortOption>("numero");
  const [showSortModal, setShowSortModal] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const showSkeletons = !hasLoaded || (isLoading && tanks.length === 0);

  const kpis = computeTankKpis(tanks);
  const activeRatio = kpis.total > 0 ? Math.round((kpis.active / kpis.total) * 100) : 0;
  const emptyRatio = kpis.total > 0 ? Math.round((kpis.empty / kpis.total) * 100) : 0;

  const normalizedSearch = search.trim();
  const searchFiltered = normalizedSearch
    ? tanks.filter((tank) => String(tank.tankNumber).includes(normalizedSearch))
    : tanks;
  const statusFiltered =
    tankFilter === "todos"
      ? searchFiltered
      : searchFiltered.filter((tank) => tank.tankStatus === tankFilter);
  const sortedTanks = sortTanks(statusFiltered, sortBy);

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
      await fetchTanks();
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudieron actualizar los datos."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleToggleSearch() {
    if (searchOpen) {
      setSearch("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
    }
  }

  const openTank = useCallback(
    (tankId: string, action?: "sowing") => {
      router.push({
        pathname: "/tanks/[id]/edit",
        params: action ? { id: tankId, action } : { id: tankId },
      });
    },
    [router],
  );

  const headerActions =
    tanks.length > 0 ? (
      <>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={searchOpen ? "Cerrar búsqueda" : "Buscar tanque"}
          activeOpacity={0.75}
          onPress={handleToggleSearch}
          className={`h-9 w-9 items-center justify-center rounded-full ${
            searchOpen || normalizedSearch.length > 0
              ? "bg-primary/12 dark:bg-primary-dark/15"
              : "bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
          }`}
        >
          <MaterialCommunityIcons
            name={searchOpen ? "close" : "magnify"}
            size={18}
            color={
              searchOpen || normalizedSearch.length > 0
                ? theme.primary
                : theme.textSecondary
            }
          />
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Ordenar tanques"
          activeOpacity={0.75}
          onPress={() => setShowSortModal(true)}
          className={`relative h-9 w-9 items-center justify-center rounded-full ${
            sortBy !== "numero"
              ? "bg-primary/12 dark:bg-primary-dark/15"
              : "bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
          }`}
        >
          <MaterialCommunityIcons
            name="sort-variant"
            size={18}
            color={sortBy !== "numero" ? theme.primary : theme.textSecondary}
          />
          {sortBy !== "numero" && (
            <View
              style={{ backgroundColor: theme.primary }}
              className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
            />
          )}
        </TouchableOpacity>
      </>
    ) : undefined;

  function renderGrid(list: Tank[]) {
    return (
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {list.map((tank) => {
          const batch = tank.activeBatch;
          return (
            <Animated.View key={tank.id} entering={FadeIn.duration(160)}>
              <TankCard
                size={tankCardSize}
                tankNumber={tank.tankNumber}
                tankStatus={tank.tankStatus}
                currentQuantity={batch?.currentQuantity}
                survivalRate={batch?.survivalRate}
                stockingDate={batch?.stockingDate}
                onPress={() => openTank(tank.id)}
                onQuickSow={() => openTank(tank.id, "sowing")}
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
        headerRight={headerActions}
        isScrollable={true}
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
      >
        <View className="pt-1">
          {/* ── Buscador desplegable bajo demanda ── */}
          {tanks.length > 0 && searchOpen && (
            <Animated.View entering={FadeIn.duration(140)} className="mb-3">
              <TextField
                placeholder="Buscar por número de tanque..."
                value={search}
                onChangeText={setSearch}
                keyboardType="number-pad"
                autoFocus
                leftAdornment={
                  <View className="pl-3">
                    <MaterialCommunityIcons
                      name="magnify"
                      size={18}
                      color={theme.textTertiary}
                    />
                  </View>
                }
                rightAdornment={
                  search.length > 0 ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Limpiar búsqueda"
                      onPress={() => setSearch("")}
                      hitSlop={8}
                      className="pr-3"
                    >
                      <MaterialCommunityIcons
                        name="close-circle"
                        size={18}
                        color={theme.textTertiary}
                      />
                    </TouchableOpacity>
                  ) : undefined
                }
              />
            </Animated.View>
          )}

          {/* ── Tarjeta única de resumen (inspirada en Resource usage) ── */}
          {tanks.length > 0 && (
            <View
              style={{
                borderColor: isDark ? theme.border : "rgba(15, 23, 42, 0.05)",
                shadowColor: "#0F172A",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: isDark ? 0 : 0.05,
                shadowRadius: 10,
                elevation: isDark ? 0 : 2,
              }}
              className="mb-4 rounded-2xl border bg-backgroundElement px-4 py-3.5 dark:bg-backgroundElement-dark"
            >
              <View className="flex-row gap-3">
                {/* Columna 1: Población */}
                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Población
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.15}
                    className="mt-1 text-lg font-bold tracking-tight text-text dark:text-text-dark"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                  >
                    {kpis.organisms.toLocaleString("es-MX")}
                  </Text>
                  <View className="mt-2 h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                    <View
                      style={{
                        width: kpis.organisms > 0 ? "100%" : "0%",
                        backgroundColor: theme.primary,
                      }}
                      className="h-full rounded-full"
                    />
                  </View>
                </View>

                {/* Columna 2: Activos */}
                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Activos
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.15}
                    className="mt-1 text-lg font-bold tracking-tight text-text dark:text-text-dark"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {kpis.active}
                    <Text className="text-xs font-normal text-textTertiary dark:text-textTertiary-dark">
                      {" "}
                      / {kpis.total}
                    </Text>
                  </Text>
                  <View className="mt-2 h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                    <View
                      style={{
                        width: `${activeRatio}%`,
                        backgroundColor: theme.success,
                      }}
                      className="h-full rounded-full"
                    />
                  </View>
                </View>

                {/* Columna 3: Libres */}
                <View className="min-w-0 flex-1">
                  <Text
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Libres
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.15}
                    className="mt-1 text-lg font-bold tracking-tight text-text dark:text-text-dark"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {kpis.empty}
                  </Text>
                  <View className="mt-2 h-1 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                    <View
                      style={{
                        width: `${emptyRatio}%`,
                        backgroundColor: theme.info,
                      }}
                      className="h-full rounded-full"
                    />
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* ── Filtros minimalistas en una línea ── */}
          {tanks.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
              className="mb-4"
            >
              {TANK_FILTER_ITEMS.map(({ status, label }) => {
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
                    activeOpacity={0.75}
                    onPress={() => setTankFilter(status)}
                    className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
                      isSelected
                        ? "bg-primary/12 dark:bg-primary-dark/15"
                        : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-xs ${
                        isSelected
                          ? "font-semibold text-primary dark:text-primary-dark"
                          : "font-medium text-textSecondary dark:text-textSecondary-dark"
                      }`}
                    >
                      {label}
                    </Text>
                    <Text
                      className={`text-[11px] ${
                        isSelected
                          ? "font-semibold text-primary/80 dark:text-primary-dark/80"
                          : "text-textTertiary dark:text-textTertiary-dark"
                      }`}
                    >
                      {count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* ── Estados de carga y vacío ── */}
          {showSkeletons && (
            <View className="flex-row flex-wrap justify-between gap-y-3">
              {[0, 1, 2, 3].map((key) => (
                <TankCardSkeleton key={key} size={tankCardSize} />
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

          {/* ── Grid continuo y limpio ── */}
          {!showSkeletons && sortedTanks.length > 0 && renderGrid(sortedTanks)}
        </View>
      </ScreenLayout>

      {/* ── Selector de ordenamiento (Bottom Sheet) ── */}
      <Modal
        visible={showSortModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSortModal(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowSortModal(false)}
          />
          <View className="rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
            <View className="mb-4 items-center">
              <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
            </View>
            <Text className="mb-3 text-base font-bold text-text dark:text-text-dark">
              Ordenar tanques por
            </Text>

            <View className="gap-2">
              {TANK_SORT_ITEMS.map((item) => {
                const isSelected = sortBy === item.value;
                return (
                  <TouchableOpacity
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    activeOpacity={0.75}
                    onPress={() => {
                      setSortBy(item.value);
                      setShowSortModal(false);
                    }}
                    className={`flex-row items-center gap-3 rounded-xl border px-3.5 py-3 ${
                      isSelected
                        ? "border-primary/40 bg-primary/10 dark:border-primary-dark/40 dark:bg-primary-dark/15"
                        : "border-border bg-background dark:border-border-dark dark:bg-background-dark"
                    }`}
                  >
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={20}
                      color={isSelected ? theme.primary : theme.textSecondary}
                    />
                    <View className="flex-1">
                      <Text
                        className={`text-sm font-semibold ${
                          isSelected
                            ? "text-primary dark:text-primary-dark"
                            : "text-text dark:text-text-dark"
                        }`}
                      >
                        {item.label}
                      </Text>
                      <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                        {item.description}
                      </Text>
                    </View>
                    {isSelected && (
                      <MaterialCommunityIcons
                        name="check"
                        size={18}
                        color={theme.primary}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text, { DEFAULT_MAX_FONT_SCALE } from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useGlobalTankMovements } from "@/features/tank-movements/hooks/use-tank-movements";
import {
  MovementType,
  type TankMovement,
} from "@/features/tank-movements/types/tank-movement";
import { useTanks } from "@/features/tanks/hooks/use-tanks";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type TypeFilter = "all" | MovementType;
type PeriodFilter = "today" | "7d" | "30d" | "month" | "all";

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: MovementType.SALE, label: "Ventas" },
  { value: MovementType.MORTALITY, label: "Mortandad" },
  { value: MovementType.TRANSFER, label: "Traslados" },
];

const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "7d", label: "7 días" },
  { value: "30d", label: "30 días" },
  { value: "month", label: "Este mes" },
  { value: "all", label: "Todo" },
];

function getDateRangeForPeriod(period: PeriodFilter): {
  from?: string;
  to?: string;
} {
  if (period === "all") return {};

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "7d") {
    start.setDate(start.getDate() - 6);
  } else if (period === "30d") {
    start.setDate(start.getDate() - 29);
  } else if (period === "month") {
    start.setDate(1);
  }

  return {
    from: start.toISOString(),
    to: now.toISOString(),
  };
}

function getMovementTitle(movement: TankMovement): string {
  const src = `T-${String(movement.sourceTank.tankNumber).padStart(2, "0")}`;
  const dst = movement.destinationTank
    ? `T-${String(movement.destinationTank.tankNumber).padStart(2, "0")}`
    : null;

  switch (movement.movementType) {
    case MovementType.TRANSFER:
      return dst ? `${src} → ${dst}` : `Traslado · ${src}`;
    case MovementType.SALE:
      return `Venta · ${src}`;
    case MovementType.MORTALITY:
      return `Mortandad · ${src}`;
  }
}

function formatMovementDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);

  const time = date.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (date.toDateString() === now.toDateString()) {
    return `Hoy · ${time}`;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return `Ayer · ${time}`;
  }

  const day = date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
  return `${day} · ${time}`;
}

export default function MovementsLedgerScreen() {
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const { tanks } = useTanks();

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("month");
  const [selectedTankId, setSelectedTankId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showTankPicker, setShowTankPicker] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const sortedTanks = useMemo(
    () => [...tanks].sort((a, b) => a.tankNumber - b.tankNumber),
    [tanks],
  );
  const selectedTank = selectedTankId
    ? sortedTanks.find((tank) => tank.id === selectedTankId) ?? null
    : null;

  const dateRange = useMemo(
    () => getDateRangeForPeriod(periodFilter),
    [periodFilter],
  );

  const queryFilters = useMemo(
    () => ({
      ...(typeFilter !== "all" ? { movementType: typeFilter } : {}),
      ...(selectedTankId ? { tankId: selectedTankId } : {}),
      ...(dateRange.from ? { from: dateRange.from } : {}),
      ...(dateRange.to ? { to: dateRange.to } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      limit: 30,
    }),
    [typeFilter, selectedTankId, dateRange, debouncedSearch],
  );

  const {
    items,
    total,
    summary,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    error,
    fetchNextPage,
    refetch,
  } = useGlobalTankMovements(queryFilters);

  const hasCustomFilter =
    typeFilter !== "all" ||
    periodFilter !== "month" ||
    selectedTankId !== null ||
    debouncedSearch.length > 0;

  function resetFilters() {
    setTypeFilter("all");
    setPeriodFilter("month");
    setSelectedTankId(null);
    setSearchInput("");
    setDebouncedSearch("");
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await refetch();
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo actualizar la bitácora."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleShare() {
    if (total === 0) {
      toast.show({
        message: "No hay movimientos para compartir con este filtro.",
        type: "info",
      });
      return;
    }

    const periodLabel =
      PERIOD_OPTIONS.find((opt) => opt.value === periodFilter)?.label ??
      "Periodo";
    const typeLabel =
      TYPE_OPTIONS.find((opt) => opt.value === typeFilter)?.label ?? "Todos";
    const lines: string[] = [
      user?.farmName
        ? `Bitácora · ${user.farmName}`
        : "Bitácora de movimientos · BioGestión",
      `Filtro: ${typeLabel} · ${periodLabel}${
        selectedTank
          ? ` · Tanque ${String(selectedTank.tankNumber).padStart(2, "0")}`
          : ""
      }${debouncedSearch ? ` · "${debouncedSearch}"` : ""}`,
      "",
      `Resumen (${total} ${total === 1 ? "registro" : "registros"}):`,
      `• Ventas: ${formatQuantity(summary.salesQuantity)} org.`,
      `• Mortandad: ${formatQuantity(summary.mortalityQuantity)} org.`,
      `• Traslados: ${formatQuantity(summary.transfersQuantity)} org.`,
    ];

    if (items.length > 0) {
      lines.push("", "Últimos registros:");
      for (const item of items.slice(0, 15)) {
        const note = item.notes?.trim() ? ` (${item.notes.trim()})` : "";
        lines.push(
          `– ${formatMovementDate(item.movementDate)} · ${getMovementTitle(item)}: ${formatQuantity(item.quantity)} org.${note}`,
        );
      }
      if (total > Math.min(items.length, 15)) {
        lines.push(`… y ${total - Math.min(items.length, 15)} registros más.`);
      }
    }

    try {
      await Share.share({ message: lines.join("\n") });
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo compartir la bitácora."),
        type: "error",
      });
    }
  }

  const headerRight = (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Compartir bitácora"
      activeOpacity={0.75}
      onPress={() => void handleShare()}
      className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
    >
      <MaterialCommunityIcons
        name="share-variant-outline"
        size={18}
        color={theme.primary}
      />
    </TouchableOpacity>
  );

  const remainingCount = Math.max(0, total - items.length);

  return (
    <ScreenLayout
      title="Bitácora"
      headerRight={headerRight}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="pb-6 pt-1">
        {/* Buscador en notas */}
        <View className="mb-3 flex-row items-center rounded-xl border border-border bg-backgroundElement px-3 py-2 dark:border-border-dark dark:bg-backgroundElement-dark">
          <MaterialCommunityIcons
            name="magnify"
            size={18}
            color={theme.textTertiary}
          />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Buscar en notas (ej. cliente, apagón…)"
            placeholderTextColor={theme.textTertiary}
            maxFontSizeMultiplier={DEFAULT_MAX_FONT_SCALE}
            returnKeyType="search"
            className="ml-2 min-w-0 flex-1 py-0.5 text-sm text-text dark:text-text-dark"
          />
          {searchInput.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
              hitSlop={8}
              onPress={() => {
                setSearchInput("");
                setDebouncedSearch("");
              }}
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={17}
                color={theme.textTertiary}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Filtro de tipo (subrayado minimalista) */}
        <View className="mb-3 flex-row border-b border-border/60 dark:border-border-dark/60">
          {TYPE_OPTIONS.map((option) => {
            const isSelected = typeFilter === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.7}
                onPress={() => setTypeFilter(option.value)}
                style={{
                  borderBottomWidth: 2,
                  borderBottomColor: isSelected ? theme.primary : "transparent",
                }}
                className="flex-1 items-center pb-2.5 pt-1"
              >
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  className={`text-xs ${
                    isSelected
                      ? "font-semibold text-primary dark:text-primary-dark"
                      : "font-medium text-textSecondary dark:text-textSecondary-dark"
                  }`}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Filtro de periodo + selector de tanque */}
        <View className="mb-4 flex-row items-center gap-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, alignItems: "center" }}
            className="flex-1"
          >
            {PERIOD_OPTIONS.map((option) => {
              const isSelected = periodFilter === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  activeOpacity={0.7}
                  onPress={() => setPeriodFilter(option.value)}
                  className="py-1"
                >
                  <Text
                    maxFontSizeMultiplier={1.12}
                    className={`text-xs ${
                      isSelected
                        ? "font-bold text-primary dark:text-primary-dark"
                        : "font-medium text-textSecondary dark:text-textSecondary-dark"
                    }`}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Filtrar por tanque"
            activeOpacity={0.75}
            onPress={() => setShowTankPicker(true)}
            className="shrink-0 flex-row items-center gap-1 border-l border-border/60 pl-2.5 dark:border-border-dark/60"
          >
            <Text
              maxFontSizeMultiplier={1.12}
              numberOfLines={1}
              className={`text-xs font-semibold ${
                selectedTank
                  ? "text-primary dark:text-primary-dark"
                  : "text-textSecondary dark:text-textSecondary-dark"
              }`}
            >
              {selectedTank
                ? `T-${String(selectedTank.tankNumber).padStart(2, "0")}`
                : "Tanques"}
            </Text>
            <MaterialCommunityIcons
              name="chevron-down"
              size={15}
              color={selectedTank ? theme.primary : theme.textTertiary}
            />
          </TouchableOpacity>
        </View>

        {/* Resumen abierto del filtro aplicado (3 columnas sin cajitas) */}
        <View className="mb-4 border-y border-border/60 py-3.5 dark:border-border-dark/60">
          <View className="flex-row gap-3">
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{ backgroundColor: theme.info }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                <Text
                  maxFontSizeMultiplier={1.1}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Ventas
                </Text>
              </View>
              <Text
                maxFontSizeMultiplier={1.12}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-0.5 text-base font-bold text-text dark:text-text-dark"
              >
                {formatQuantity(summary.salesQuantity)}
              </Text>
            </View>

            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{ backgroundColor: theme.danger }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                <Text
                  maxFontSizeMultiplier={1.1}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Mortandad
                </Text>
              </View>
              <Text
                maxFontSizeMultiplier={1.12}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-0.5 text-base font-bold text-text dark:text-text-dark"
              >
                {formatQuantity(summary.mortalityQuantity)}
              </Text>
            </View>

            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{ backgroundColor: theme.success }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                <Text
                  maxFontSizeMultiplier={1.1}
                  numberOfLines={1}
                  className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                >
                  Traslados
                </Text>
              </View>
              <Text
                maxFontSizeMultiplier={1.12}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-0.5 text-base font-bold text-text dark:text-text-dark"
              >
                {formatQuantity(summary.transfersQuantity)}
              </Text>
            </View>
          </View>

          <View className="mt-2.5 flex-row items-center justify-between">
            <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
              {total} {total === 1 ? "registro encontrado" : "registros encontrados"}
              {isFetching && !isLoading && !isFetchingNextPage
                ? " · Actualizando…"
                : ""}
            </Text>

            {hasCustomFilter && (
              <TouchableOpacity hitSlop={8} onPress={resetFilters}>
                <Text className="text-[11px] font-semibold text-primary dark:text-primary-dark">
                  Limpiar filtros
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Listado de movimientos */}
        {isLoading && items.length === 0 ? (
          <View className="gap-3 pt-1">
            {[0, 1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} className="h-14 w-full rounded-xl" />
            ))}
          </View>
        ) : error && items.length === 0 ? (
          <EmptyState
            icon="wifi-off"
            title="No se pudo cargar la bitácora"
            description={error}
            actionLabel="Reintentar"
            onAction={() => void refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="clipboard-text-outline"
            title="Sin movimientos en este filtro"
            description="Prueba cambiando el periodo, el tipo de registro o el texto de búsqueda."
            actionLabel={hasCustomFilter ? "Restablecer filtros" : undefined}
            onAction={hasCustomFilter ? resetFilters : undefined}
          />
        ) : (
          <View>
            {items.map((movement, index) => {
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
                <TouchableOpacity
                  key={movement.id}
                  accessibilityRole="button"
                  activeOpacity={0.72}
                  onPress={() =>
                    router.push({
                      pathname: "/tanks/[id]/edit",
                      params: { id: movement.sourceTank.id },
                    })
                  }
                  className={`flex-row items-center py-3.5 ${
                    index > 0
                      ? "border-t border-border/50 dark:border-border-dark/50"
                      : ""
                  }`}
                >
                  <View
                    style={{ backgroundColor: `${iconColor}14` }}
                    className="mr-3 h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  >
                    <MaterialCommunityIcons
                      name={iconName}
                      size={15}
                      color={iconColor}
                    />
                  </View>

                  <View className="min-w-0 flex-1 pr-3">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-medium text-text dark:text-text-dark"
                    >
                      {getMovementTitle(movement)}
                    </Text>
                    <Text
                      numberOfLines={2}
                      className="mt-0.5 text-xs text-textTertiary dark:text-textTertiary-dark"
                    >
                      {formatMovementDate(movement.movementDate)}
                      {movement.notes?.trim()
                        ? ` · ${movement.notes.trim()}`
                        : ""}
                    </Text>
                  </View>

                  <View className="shrink-0 items-end">
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-sm font-semibold text-text dark:text-text-dark"
                    >
                      {formatQuantity(movement.quantity)}
                    </Text>
                    <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                      org.
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            {hasNextPage && (
              <TouchableOpacity
                accessibilityRole="button"
                activeOpacity={0.75}
                disabled={isFetchingNextPage}
                onPress={() => void fetchNextPage()}
                className="mt-3 items-center justify-center border-t border-border/50 py-3.5 dark:border-border-dark/50"
              >
                {isFetchingNextPage ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                    Cargar más ({remainingCount}{" "}
                    {remainingCount === 1 ? "restante" : "restantes"})
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Modal selector de tanque */}
        <Modal
          visible={showTankPicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowTankPicker(false)}
        >
          <View className="flex-1 justify-end bg-black/50">
            <Pressable
              className="absolute inset-0"
              onPress={() => setShowTankPicker(false)}
            />
            <View className="max-h-[70%] rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
              <View className="mb-3 items-center">
                <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
              </View>

              <View className="mb-3 flex-row items-center justify-between">
                <Text className="text-base font-bold text-text dark:text-text-dark">
                  Filtrar por tanque
                </Text>
                <TouchableOpacity
                  hitSlop={8}
                  onPress={() => setShowTankPicker(false)}
                  className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={18}
                    color={theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <TouchableOpacity
                  accessibilityRole="button"
                  activeOpacity={0.7}
                  onPress={() => {
                    setSelectedTankId(null);
                    setShowTankPicker(false);
                  }}
                  className="flex-row items-center justify-between py-3.5"
                >
                  <Text
                    className={`text-sm ${
                      selectedTankId === null
                        ? "font-semibold text-primary dark:text-primary-dark"
                        : "font-medium text-text dark:text-text-dark"
                    }`}
                  >
                    Todos los tanques
                  </Text>
                  {selectedTankId === null && (
                    <MaterialCommunityIcons
                      name="check"
                      size={18}
                      color={theme.primary}
                    />
                  )}
                </TouchableOpacity>

                {sortedTanks.map((tank) => {
                  const isSelected = selectedTankId === tank.id;
                  return (
                    <TouchableOpacity
                      key={tank.id}
                      accessibilityRole="button"
                      activeOpacity={0.7}
                      onPress={() => {
                        setSelectedTankId(tank.id);
                        setShowTankPicker(false);
                      }}
                      className="flex-row items-center justify-between border-t border-border/50 py-3.5 dark:border-border-dark/50"
                    >
                      <Text
                        className={`text-sm ${
                          isSelected
                            ? "font-semibold text-primary dark:text-primary-dark"
                            : "font-medium text-text dark:text-text-dark"
                        }`}
                      >
                        Tanque {String(tank.tankNumber).padStart(2, "0")}
                      </Text>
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
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </ScreenLayout>
  );
}

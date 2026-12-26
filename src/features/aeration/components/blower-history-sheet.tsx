import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import { SENSOR_MAX_PSI } from "@/features/aeration/constants/aeration.constants";
import {
  getAerationIncidentsService,
  getAerationReadingsChartService,
} from "@/features/aeration/services/aeration.service";
import type {
  AerationChartReading,
  AerationReadingPeriod,
} from "@/features/aeration/types/aeration";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

interface BlowerHistorySheetProps {
  visible: boolean;
  blowerConfigId: string;
  blowerName: string;
  threshold: number;
  initialTodayReadings?: AerationChartReading[];
  onClose: () => void;
}

const PERIOD_OPTIONS: {
  value: AerationReadingPeriod;
  label: string;
  bucketNote: string;
}[] = [
  { value: "today", label: "Hoy", bucketNote: "lecturas de hoy" },
  { value: "7d", label: "7 días", bucketNote: "agrupado por hora" },
  { value: "month", label: "Mes", bucketNote: "agrupado cada 4 h" },
  { value: "year", label: "Año", bucketNote: "agrupado por día" },
  { value: "all", label: "Todo", bucketNote: "histórico completo" },
];

const CHART_HEIGHT = 172;
const PLOT_TOP = 12;
const PLOT_BOTTOM = 12;
const PLOT_HEIGHT = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;

function formatPointTimestamp(
  iso: string,
  period: AerationReadingPeriod,
  compact = false,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";

  if (period === "today") {
    const time = date.toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return compact ? time : `Hoy · ${time}`;
  }

  if (period === "7d" || period === "month") {
    const day = date.toLocaleDateString("es-MX", {
      day: "numeric",
      month: "short",
    });
    if (compact) return day;
    const time = date.toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return `${day} · ${time}`;
  }

  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(compact ? {} : { year: "numeric" }),
  });
}

function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 1) return "< 1 min";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${hours} h ${rem} min` : `${hours} h`;
}

function formatIncidentRange(
  startedAt: string,
  endedAt: string | null,
  ongoing: boolean,
): string {
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) return "--";

  const now = new Date();
  const isToday = start.toDateString() === now.toDateString();
  const startDay = isToday
    ? "Hoy"
    : start.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  const startTime = start.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (ongoing || !endedAt) {
    return `${startDay} · ${startTime} · En curso`;
  }

  const end = new Date(endedAt);
  if (Number.isNaN(end.getTime())) {
    return `${startDay} · ${startTime}`;
  }

  const endTime = end.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (start.toDateString() === end.toDateString()) {
    return `${startDay} · ${startTime}–${endTime}`;
  }

  const endDay = end.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
  });
  return `${startDay} ${startTime} → ${endDay} ${endTime}`;
}

export default function BlowerHistorySheet({
  visible,
  blowerConfigId,
  blowerName,
  threshold,
  initialTodayReadings,
  onClose,
}: BlowerHistorySheetProps) {
  const theme = useTheme();
  const [period, setPeriod] = useState<AerationReadingPeriod>("today");
  const [chartWidth, setChartWidth] = useState(0);
  const [selectedState, setSelectedState] = useState<{
    scope: string;
    index: number;
  } | null>(null);

  const scopeKey = `${blowerConfigId}:${period}`;

  const historyQuery = useQuery({
    queryKey: ["aeration", "readings-chart", period, blowerConfigId],
    queryFn: () => getAerationReadingsChartService(period, blowerConfigId),
    enabled: visible && Boolean(blowerConfigId),
    staleTime: 60_000,
    initialData:
      period === "today" && initialTodayReadings && initialTodayReadings.length > 0
        ? initialTodayReadings
        : undefined,
  });

  const incidentsQuery = useQuery({
    queryKey: ["aeration", "incidents", period, blowerConfigId],
    queryFn: () =>
      getAerationIncidentsService({
        period,
        blowerConfigId,
        limit: 20,
      }),
    enabled: visible && Boolean(blowerConfigId),
    staleTime: 60_000,
  });

  const incidentsData = incidentsQuery.data;

  const readings = useMemo(
    () =>
      (historyQuery.data ?? []).filter(
        (item) => Number.isFinite(item.psi) && Boolean(item.date),
      ),
    [historyQuery.data],
  );

  const selectedIndex =
    selectedState &&
    selectedState.scope === scopeKey &&
    selectedState.index >= 0 &&
    selectedState.index < readings.length
      ? selectedState.index
      : null;

  const stats = useMemo(() => {
    if (readings.length === 0) {
      return {
        minPsi: null as number | null,
        avgPsi: null as number | null,
        maxPsi: null as number | null,
        totalSamples: 0,
        totalAlerts: 0,
        hasRangeBand: false,
        alertEvents: [] as AerationChartReading[],
      };
    }

    let minPsi = Infinity;
    let maxPsi = -Infinity;
    let weightedSum = 0;
    let totalSamples = 0;
    let totalAlerts = 0;
    let hasRangeBand = false;
    const alertEvents: AerationChartReading[] = [];

    for (const item of readings) {
      const low = Number.isFinite(item.minPsi) ? (item.minPsi as number) : item.psi;
      const high = Number.isFinite(item.maxPsi) ? (item.maxPsi as number) : item.psi;
      const samples =
        typeof item.samplesCount === "number" && item.samplesCount > 0
          ? item.samplesCount
          : 1;
      const alerts =
        typeof item.alertsCount === "number"
          ? item.alertsCount
          : item.isAlert
            ? 1
            : 0;

      if (low < minPsi) minPsi = low;
      if (high > maxPsi) maxPsi = high;
      if (high - low > 0.03) hasRangeBand = true;

      weightedSum += item.psi * samples;
      totalSamples += samples;
      totalAlerts += alerts;

      if (item.isAlert || alerts > 0) {
        alertEvents.push(item);
      }
    }

    alertEvents.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

    return {
      minPsi: Number.isFinite(minPsi) ? minPsi : null,
      avgPsi: totalSamples > 0 ? weightedSum / totalSamples : null,
      maxPsi: Number.isFinite(maxPsi) ? maxPsi : null,
      totalSamples,
      totalAlerts,
      hasRangeBand,
      alertEvents: alertEvents.slice(0, 5),
    };
  }, [readings]);

  const chartMax = useMemo(() => {
    const highest = Math.max(
      SENSOR_MAX_PSI,
      threshold + 0.5,
      stats.maxPsi ?? 0,
    );
    return Math.ceil(highest * 2) / 2;
  }, [stats.maxPsi, threshold]);

  const geometry = useMemo(() => {
    const width = Math.max(chartWidth, 1);
    const toX = (index: number) =>
      readings.length <= 1
        ? width / 2
        : (index / (readings.length - 1)) * width;
    const toY = (value: number) => {
      const clamped = Math.max(0, Math.min(chartMax, value));
      return PLOT_TOP + (1 - clamped / (chartMax || 1)) * PLOT_HEIGHT;
    };

    const points = readings.map((item, index) => {
      const low = Number.isFinite(item.minPsi) ? (item.minPsi as number) : item.psi;
      const high = Number.isFinite(item.maxPsi) ? (item.maxPsi as number) : item.psi;
      return {
        index,
        item,
        x: toX(index),
        y: toY(item.psi),
        minY: toY(low),
        maxY: toY(high),
        low,
        high,
      };
    });

    const avgPath = points
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");

    const areaPath =
      points.length > 1
        ? `${avgPath} L${points[points.length - 1].x.toFixed(1)},${(PLOT_TOP + PLOT_HEIGHT).toFixed(1)} L${points[0].x.toFixed(1)},${(PLOT_TOP + PLOT_HEIGHT).toFixed(1)} Z`
        : "";

    let bandPath = "";
    if (stats.hasRangeBand && points.length > 1) {
      const upper = points
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.maxY.toFixed(1)}`,
        )
        .join(" ");
      const lower = [...points]
        .reverse()
        .map((p) => `L${p.x.toFixed(1)},${p.minY.toFixed(1)}`)
        .join(" ");
      bandPath = `${upper} ${lower} Z`;
    }

    const alertPoints = points.filter(
      (p) => p.item.isAlert || (p.item.alertsCount ?? 0) > 0,
    );

    return {
      points,
      avgPath,
      areaPath,
      bandPath,
      alertPoints,
      thresholdY: toY(threshold),
    };
  }, [chartWidth, readings, chartMax, threshold, stats.hasRangeBand]);

  function handleChartTouch(event: GestureResponderEvent) {
    if (readings.length === 0 || chartWidth <= 0) return;
    const x = Math.max(0, Math.min(chartWidth, event.nativeEvent.locationX));
    const ratio = readings.length === 1 ? 0 : x / chartWidth;
    const index = Math.round(ratio * (readings.length - 1));
    setSelectedState({ scope: scopeKey, index });
  }

  const activePoint =
    selectedIndex !== null ? geometry.points[selectedIndex] ?? null : null;
  const activePeriodMeta =
    PERIOD_OPTIONS.find((opt) => opt.value === period) ?? PERIOD_OPTIONS[0];

  const isLoadingFirst = historyQuery.isLoading && readings.length === 0;
  const lineColor = theme.primary;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/50">
        <Pressable className="absolute inset-0" onPress={onClose} />

        <View className="max-h-[88%] rounded-t-3xl bg-backgroundElement px-5 pb-8 pt-3 dark:bg-backgroundElement-dark">
          {/* Indicador de arrastre */}
          <View className="mb-3 items-center">
            <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
          </View>

          {/* Cabecera */}
          <View className="mb-3 flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1">
              <Text
                numberOfLines={1}
                className="text-base font-bold text-text dark:text-text-dark"
              >
                {blowerName}
              </Text>
              <Text className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark">
                Historial de presión · Umbral {threshold.toFixed(1)} PSI
              </Text>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Cerrar historial"
              hitSlop={8}
              onPress={onClose}
              className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
            >
              <MaterialCommunityIcons
                name="close"
                size={19}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Selector minimalista de periodo (subrayado limpio, sin cajitas) */}
          <View className="mb-4 flex-row border-b border-border/60 dark:border-border-dark/60">
            {PERIOD_OPTIONS.map((option) => {
              const isSelected = period === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  activeOpacity={0.7}
                  onPress={() => setPeriod(option.value)}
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

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Lectura interactiva al tocar/deslizar */}
            <View className="mb-2 min-h-[20px] flex-row flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              {activePoint ? (
                <>
                  <Text
                    maxFontSizeMultiplier={1.12}
                    className="text-xs text-textSecondary dark:text-textSecondary-dark"
                  >
                    <Text className="font-semibold text-text dark:text-text-dark">
                      {formatPointTimestamp(activePoint.item.date, period)}
                    </Text>
                    {" · "}
                    <Text
                      style={{
                        color:
                          activePoint.item.isAlert ||
                          activePoint.low <= threshold
                            ? theme.danger
                            : theme.primary,
                        fontVariant: ["tabular-nums"],
                      }}
                      className="font-bold"
                    >
                      {activePoint.item.psi.toFixed(2)} PSI
                    </Text>
                    {activePoint.high - activePoint.low > 0.02 && (
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className="text-textTertiary dark:text-textTertiary-dark"
                      >
                        {` (${activePoint.low.toFixed(2)}–${activePoint.high.toFixed(2)})`}
                      </Text>
                    )}
                    {(activePoint.item.alertsCount ?? 0) > 0 && (
                      <Text
                        style={{ color: theme.danger }}
                        className="font-semibold"
                      >
                        {` · ${activePoint.item.alertsCount} ${
                          activePoint.item.alertsCount === 1
                            ? "alerta"
                            : "alertas"
                        }`}
                      </Text>
                    )}
                  </Text>

                  <TouchableOpacity
                    hitSlop={8}
                    onPress={() => setSelectedState(null)}
                  >
                    <Text className="text-[11px] font-medium text-textTertiary dark:text-textTertiary-dark">
                      Limpiar
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                    {readings.length > 0
                      ? "Toca o desliza sobre la gráfica para ver detalle"
                      : activePeriodMeta.bucketNote}
                  </Text>
                  {historyQuery.isFetching && !isLoadingFirst && (
                    <ActivityIndicator size="small" color={theme.primary} />
                  )}
                </>
              )}
            </View>

            {/* Gráfica SVG interactiva */}
            {isLoadingFirst ? (
              <View
                style={{ height: CHART_HEIGHT }}
                className="items-center justify-center"
              >
                <ActivityIndicator size="small" color={theme.primary} />
                <Text className="mt-2 text-xs text-textTertiary dark:text-textTertiary-dark">
                  Cargando historial…
                </Text>
              </View>
            ) : historyQuery.isError && readings.length === 0 ? (
              <View
                style={{ height: CHART_HEIGHT }}
                className="items-center justify-center px-4"
              >
                <MaterialCommunityIcons
                  name="wifi-off"
                  size={22}
                  color={theme.textTertiary}
                />
                <Text className="mt-2 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                  No se pudo cargar el historial de este periodo.
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => void historyQuery.refetch()}
                  className="mt-2 py-1"
                >
                  <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                    Reintentar
                  </Text>
                </TouchableOpacity>
              </View>
            ) : readings.length === 0 ? (
              <View
                style={{ height: CHART_HEIGHT }}
                className="items-center justify-center px-4"
              >
                <MaterialCommunityIcons
                  name="chart-line"
                  size={24}
                  color={theme.textTertiary}
                />
                <Text className="mt-2 text-center text-xs text-textTertiary dark:text-textTertiary-dark">
                  Sin lecturas registradas en este periodo.
                </Text>
              </View>
            ) : (
              <View>
                <View className="flex-row">
                  {/* Eje Y */}
                  <View
                    style={{
                      width: 32,
                      height: CHART_HEIGHT,
                      paddingTop: PLOT_TOP - 5,
                      paddingBottom: PLOT_BOTTOM - 5,
                    }}
                    className="justify-between pr-1.5"
                  >
                    <Text
                      maxFontSizeMultiplier={1.08}
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-right text-[10px] text-textTertiary dark:text-textTertiary-dark"
                    >
                      {chartMax.toFixed(1)}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.08}
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-right text-[10px] text-textTertiary dark:text-textTertiary-dark"
                    >
                      {(chartMax / 2).toFixed(1)}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.08}
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-right text-[10px] text-textTertiary dark:text-textTertiary-dark"
                    >
                      0.0
                    </Text>
                  </View>

                  {/* Área de dibujo táctil */}
                  <View
                    className="flex-1"
                    style={{ height: CHART_HEIGHT }}
                    onLayout={({ nativeEvent }) => {
                      const nextWidth = Math.round(nativeEvent.layout.width);
                      if (nextWidth > 0 && nextWidth !== chartWidth) {
                        setChartWidth(nextWidth);
                      }
                    }}
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderTerminationRequest={() => false}
                    onResponderGrant={handleChartTouch}
                    onResponderMove={handleChartTouch}
                  >
                    {chartWidth > 0 && (
                      <Svg width={chartWidth} height={CHART_HEIGHT}>
                        {/* Guías horizontales sutiles */}
                        {[0, 0.5, 1].map((fraction) => {
                          const y = PLOT_TOP + fraction * PLOT_HEIGHT;
                          return (
                            <Line
                              key={fraction}
                              x1={0}
                              y1={y}
                              x2={chartWidth}
                              y2={y}
                              stroke={theme.border}
                              strokeOpacity={0.55}
                              strokeWidth={1}
                            />
                          );
                        })}

                        {/* Banda Mín–Máx en cubetas agrupadas */}
                        {geometry.bandPath ? (
                          <Path
                            d={geometry.bandPath}
                            fill={lineColor}
                            fillOpacity={0.14}
                          />
                        ) : geometry.areaPath ? (
                          <Path
                            d={geometry.areaPath}
                            fill={lineColor}
                            fillOpacity={0.1}
                          />
                        ) : null}

                        {/* Línea punteada del umbral */}
                        <Line
                          x1={0}
                          y1={geometry.thresholdY}
                          x2={chartWidth}
                          y2={geometry.thresholdY}
                          stroke={theme.warning}
                          strokeOpacity={0.85}
                          strokeWidth={1.25}
                          strokeDasharray="4 4"
                        />

                        {/* Curva principal de presión promedio */}
                        {geometry.points.length > 1 && (
                          <Path
                            d={geometry.avgPath}
                            stroke={lineColor}
                            strokeWidth={2.2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            fill="none"
                          />
                        )}

                        {geometry.points.length === 1 && (
                          <Circle
                            cx={geometry.points[0].x}
                            cy={geometry.points[0].y}
                            r={4}
                            fill={lineColor}
                          />
                        )}

                        {/* Puntos rojos donde hubo caída/alerta (posicionados en minPsi) */}
                        {geometry.alertPoints.map((p) => (
                          <Circle
                            key={`alert-${p.index}`}
                            cx={p.x}
                            cy={p.minY}
                            r={3.5}
                            fill={theme.danger}
                            stroke={theme.backgroundElement}
                            strokeWidth={1.25}
                          />
                        ))}

                        {/* Guía vertical y punto activo al tocar */}
                        {activePoint && (
                          <>
                            <Line
                              x1={activePoint.x}
                              y1={PLOT_TOP}
                              x2={activePoint.x}
                              y2={PLOT_TOP + PLOT_HEIGHT}
                              stroke={theme.textTertiary}
                              strokeWidth={1}
                              strokeDasharray="3 3"
                            />
                            {activePoint.high - activePoint.low > 0.03 && (
                              <Line
                                x1={activePoint.x}
                                y1={activePoint.maxY}
                                x2={activePoint.x}
                                y2={activePoint.minY}
                                stroke={
                                  activePoint.item.isAlert
                                    ? theme.danger
                                    : lineColor
                                }
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                strokeOpacity={0.5}
                              />
                            )}
                            <Circle
                              cx={activePoint.x}
                              cy={activePoint.y}
                              r={5}
                              fill={
                                activePoint.item.isAlert
                                  ? theme.danger
                                  : lineColor
                              }
                              stroke={theme.backgroundElement}
                              strokeWidth={2}
                            />
                          </>
                        )}
                      </Svg>
                    )}
                  </View>
                </View>

                {/* Etiquetas del eje X */}
                <View className="mt-1 flex-row items-center justify-between pl-8">
                  <Text
                    maxFontSizeMultiplier={1.08}
                    className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
                  >
                    {formatPointTimestamp(readings[0].date, period, true)}
                  </Text>
                  {readings.length > 2 && (
                    <Text
                      maxFontSizeMultiplier={1.08}
                      className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
                    >
                      {formatPointTimestamp(
                        readings[Math.floor((readings.length - 1) / 2)].date,
                        period,
                        true,
                      )}
                    </Text>
                  )}
                  {readings.length > 1 && (
                    <Text
                      maxFontSizeMultiplier={1.08}
                      className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
                    >
                      {formatPointTimestamp(
                        readings[readings.length - 1].date,
                        period,
                        true,
                      )}
                    </Text>
                  )}
                </View>

                {/* Leyenda discreta */}
                <View className="mt-2.5 flex-row flex-wrap items-center gap-x-4 gap-y-1 pl-8">
                  <View className="flex-row items-center gap-1.5">
                    <View
                      style={{ backgroundColor: lineColor }}
                      className="h-0.5 w-3 rounded-full"
                    />
                    <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                      Promedio
                    </Text>
                  </View>
                  {stats.hasRangeBand && (
                    <View className="flex-row items-center gap-1.5">
                      <View
                        style={{ backgroundColor: lineColor, opacity: 0.25 }}
                        className="h-2.5 w-3 rounded-sm"
                      />
                      <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                        Rango mín–máx
                      </Text>
                    </View>
                  )}
                  <View className="flex-row items-center gap-1.5">
                    <View
                      style={{ backgroundColor: theme.warning }}
                      className="h-0.5 w-3 rounded-full"
                    />
                    <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                      Umbral
                    </Text>
                  </View>
                  {stats.totalAlerts > 0 && (
                    <View className="flex-row items-center gap-1.5">
                      <View
                        style={{ backgroundColor: theme.danger }}
                        className="h-2 w-2 rounded-full"
                      />
                      <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                        Caída en alerta
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Resumen abierto de 4 columnas */}
            {readings.length > 0 && (
              <View className="mt-5 border-t border-border/60 pt-4 dark:border-border-dark/60">
                <View className="flex-row gap-2">
                  <View className="min-w-0 flex-1">
                    <Text
                      maxFontSizeMultiplier={1.1}
                      numberOfLines={1}
                      className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
                    >
                      Mínima
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.12}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{
                        color:
                          stats.minPsi !== null && stats.minPsi <= threshold
                            ? theme.danger
                            : theme.text,
                        fontVariant: ["tabular-nums"],
                      }}
                      className="mt-0.5 text-sm font-bold"
                    >
                      {stats.minPsi !== null ? stats.minPsi.toFixed(2) : "--"}
                    </Text>
                  </View>

                  <View className="min-w-0 flex-1">
                    <Text
                      maxFontSizeMultiplier={1.1}
                      numberOfLines={1}
                      className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
                    >
                      Promedio
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.12}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="mt-0.5 text-sm font-bold text-text dark:text-text-dark"
                    >
                      {stats.avgPsi !== null ? stats.avgPsi.toFixed(2) : "--"}
                    </Text>
                  </View>

                  <View className="min-w-0 flex-1">
                    <Text
                      maxFontSizeMultiplier={1.1}
                      numberOfLines={1}
                      className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
                    >
                      Máxima
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.12}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="mt-0.5 text-sm font-bold text-text dark:text-text-dark"
                    >
                      {stats.maxPsi !== null ? stats.maxPsi.toFixed(2) : "--"}
                    </Text>
                  </View>

                  <View className="min-w-0 flex-1">
                    <Text
                      maxFontSizeMultiplier={1.1}
                      numberOfLines={1}
                      className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
                    >
                      {incidentsData ? "Incidentes" : "Alertas"}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={1.12}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{
                        color:
                          (incidentsData?.totalIncidents ?? stats.totalAlerts) > 0
                            ? theme.danger
                            : theme.success,
                        fontVariant: ["tabular-nums"],
                      }}
                      className="mt-0.5 text-sm font-bold"
                    >
                      {incidentsData?.totalIncidents ?? stats.totalAlerts}
                    </Text>
                  </View>
                </View>

                <Text className="mt-2 text-[11px] text-textTertiary dark:text-textTertiary-dark">
                  {stats.totalSamples.toLocaleString("es-MX")}{" "}
                  {stats.totalSamples === 1 ? "lectura" : "lecturas"} ·{" "}
                  {activePeriodMeta.bucketNote}
                </Text>
              </View>
            )}

            {/* Episodios reales de caída de presión (con inicio, fin y duración) */}
            <View className="mt-4 border-t border-border/60 pt-4 dark:border-border-dark/60">
              <View className="mb-2 flex-row items-center justify-between gap-2">
                <Text className="text-xs font-semibold text-text dark:text-text-dark">
                  Incidentes de presión
                </Text>
                {incidentsData && incidentsData.totalIncidents > 0 && (
                  <Text
                    style={{
                      color:
                        incidentsData.ongoingCount > 0
                          ? theme.danger
                          : theme.textTertiary,
                      fontVariant: ["tabular-nums"],
                    }}
                    className="text-[11px] font-medium"
                  >
                    {incidentsData.ongoingCount > 0
                      ? `${incidentsData.ongoingCount} en curso · `
                      : ""}
                    {formatDurationMinutes(incidentsData.totalDurationMinutes)}
                  </Text>
                )}
              </View>

              {incidentsQuery.isLoading && !incidentsData ? (
                <Text className="py-2 text-xs text-textTertiary dark:text-textTertiary-dark">
                  Cargando incidentes…
                </Text>
              ) : incidentsData && incidentsData.items.length > 0 ? (
                incidentsData.items.slice(0, 8).map((incident, index) => (
                  <View
                    key={incident.id}
                    className={`flex-row items-center justify-between py-2.5 ${
                      index > 0
                        ? "border-t border-border/40 dark:border-border-dark/40"
                        : ""
                    }`}
                  >
                    <View className="min-w-0 flex-1 flex-row items-center gap-2 pr-3">
                      <View
                        style={{ backgroundColor: theme.danger }}
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                      />
                      <View className="min-w-0 flex-1">
                        <Text
                          numberOfLines={1}
                          className="text-xs font-medium text-text dark:text-text-dark"
                        >
                          {formatIncidentRange(
                            incident.startedAt,
                            incident.endedAt,
                            incident.ongoing,
                          )}
                        </Text>
                        <Text className="mt-0.5 text-[11px] text-textTertiary dark:text-textTertiary-dark">
                          Duración{" "}
                          <Text
                            style={{
                              color: incident.ongoing
                                ? theme.danger
                                : theme.textSecondary,
                            }}
                            className="font-semibold"
                          >
                            {formatDurationMinutes(incident.durationMinutes)}
                          </Text>
                          {incident.readingsCount > 1
                            ? ` · ${incident.readingsCount} lecturas`
                            : ""}
                        </Text>
                      </View>
                    </View>

                    <View className="shrink-0 items-end">
                      <Text
                        style={{
                          color: theme.danger,
                          fontVariant: ["tabular-nums"],
                        }}
                        className="text-xs font-bold"
                      >
                        {incident.minPsi.toFixed(2)} PSI
                      </Text>
                      <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                        mínimo
                      </Text>
                    </View>
                  </View>
                ))
              ) : !incidentsData && stats.alertEvents.length > 0 ? (
                stats.alertEvents.map((event, index) => {
                  const minVal = Number.isFinite(event.minPsi)
                    ? (event.minPsi as number)
                    : event.psi;
                  const count = event.alertsCount ?? 1;

                  return (
                    <View
                      key={`${event.date}-${index}`}
                      className={`flex-row items-center justify-between py-2 ${
                        index > 0
                          ? "border-t border-border/40 dark:border-border-dark/40"
                          : ""
                      }`}
                    >
                      <View className="min-w-0 flex-1 flex-row items-center gap-2 pr-3">
                        <View
                          style={{ backgroundColor: theme.danger }}
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                        />
                        <View className="min-w-0 flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-xs font-medium text-text dark:text-text-dark"
                          >
                            {formatPointTimestamp(event.date, period)}
                          </Text>
                          {count > 1 && (
                            <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
                              {count} lecturas en alerta · prom.{" "}
                              {event.psi.toFixed(2)} PSI
                            </Text>
                          )}
                        </View>
                      </View>

                      <Text
                        style={{
                          color: theme.danger,
                          fontVariant: ["tabular-nums"],
                        }}
                        className="shrink-0 text-xs font-bold"
                      >
                        {minVal.toFixed(2)} PSI
                      </Text>
                    </View>
                  );
                })
              ) : (
                <Text className="py-1 text-xs text-textTertiary dark:text-textTertiary-dark">
                  Sin incidentes de presión registrados en este periodo.
                </Text>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

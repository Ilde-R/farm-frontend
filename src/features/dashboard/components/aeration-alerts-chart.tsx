import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import { SENSOR_MAX_PSI } from "@/features/aeration/constants/aeration.constants";
import { useMemo, useState } from "react";
import { TouchableOpacity, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import type {
  DashboardAerationAlertPoint,
  DashboardPeriod,
} from "../types/dashboard";

interface AerationAlertsChartProps {
  period: DashboardPeriod;
  periodSubtitle: string;
  alertsInPeriod: number;
  series: DashboardAerationAlertPoint[];
  referenceThreshold?: number | null;
}

const WEEKDAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTH_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function parseBucketDate(raw: string): {
  year: number;
  month: number;
  day: number | null;
} {
  const parts = raw.split("-").map(Number);
  return {
    year: parts[0] || 2026,
    month: parts[1] || 1,
    day: parts.length >= 3 ? parts[2] : null,
  };
}

function formatBucketLabel(raw: string, period: DashboardPeriod): string {
  const { year, month, day } = parseBucketDate(raw);
  const monthLabel = MONTH_SHORT[Math.max(0, Math.min(11, month - 1))] ?? "";
  if (period === "year" || day === null) {
    return `${monthLabel} ${year}`;
  }
  return `${day} ${monthLabel.toLowerCase()}`;
}

function formatAxisLabel(raw: string, period: DashboardPeriod): string {
  const { year, month, day } = parseBucketDate(raw);
  const monthLabel = MONTH_SHORT[Math.max(0, Math.min(11, month - 1))] ?? "";
  if (period === "year" || day === null) return monthLabel;
  if (period === "7d") {
    const localDate = new Date(year, month - 1, day);
    return WEEKDAY_SHORT[localDate.getDay()] ?? String(day);
  }
  return `${day} ${monthLabel.toLowerCase()}`;
}

const CHART_HEIGHT = 86;
const PLOT_TOP = 10;
const PLOT_BOTTOM = 8;
const PLOT_HEIGHT = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;

export default function AerationAlertsChart({
  period,
  periodSubtitle,
  alertsInPeriod,
  series,
  referenceThreshold,
}: AerationAlertsChartProps) {
  const theme = useTheme();
  const [chartWidth, setChartWidth] = useState(0);
  const [selection, setSelection] = useState<{
    period: DashboardPeriod;
    index: number;
  } | null>(null);

  const selectedIndex =
    selection &&
    selection.period === period &&
    selection.index >= 0 &&
    selection.index < series.length
      ? selection.index
      : null;

  const summaryStats = useMemo(() => {
    let minPsi: number | null = null;
    let avgSum = 0;
    let avgCount = 0;
    let maxPsi = 0;
    let maxAlerts = 0;
    let hasReadings = false;

    for (const point of series) {
      if (point.minPsi !== null && Number.isFinite(point.minPsi)) {
        hasReadings = true;
        minPsi = minPsi === null ? point.minPsi : Math.min(minPsi, point.minPsi);
        maxPsi = Math.max(maxPsi, point.minPsi);
      }
      if (point.avgPsi !== null && Number.isFinite(point.avgPsi)) {
        hasReadings = true;
        avgSum += point.avgPsi;
        avgCount += 1;
        maxPsi = Math.max(maxPsi, point.avgPsi);
      }
      if (point.alertsCount > maxAlerts) {
        maxAlerts = point.alertsCount;
      }
    }

    return {
      minPsi,
      avgPsi: avgCount > 0 ? avgSum / avgCount : null,
      maxPsi,
      maxAlerts,
      hasReadings,
    };
  }, [series]);

  const chartMax = Math.max(
    SENSOR_MAX_PSI,
    referenceThreshold ?? 0,
    summaryStats.maxPsi,
  );

  const geometry = useMemo(() => {
    const width = Math.max(chartWidth, 1);
    const count = series.length;
    const slotWidth = count > 0 ? width / count : width;

    const toX = (index: number) =>
      count <= 1 ? width / 2 : (index + 0.5) * slotWidth;
    const toY = (value: number) => {
      const clamped = Math.max(0, Math.min(chartMax, value));
      return PLOT_TOP + (1 - clamped / (chartMax || 1)) * PLOT_HEIGHT;
    };

    // Construye segmentos continuos (salta cubetas sin lecturas sin conectar falsamente).
    const pathSegments: string[] = [];
    let currentSegment: string[] = [];
    const points: {
      index: number;
      point: DashboardAerationAlertPoint;
      x: number;
      avgY: number | null;
      minY: number | null;
    }[] = [];

    for (let index = 0; index < series.length; index += 1) {
      const point = series[index];
      const x = toX(index);
      const avgY = point.avgPsi !== null ? toY(point.avgPsi) : null;
      const minY = point.minPsi !== null ? toY(point.minPsi) : null;

      if (avgY !== null) {
        currentSegment.push(
          `${currentSegment.length === 0 ? "M" : "L"}${x.toFixed(1)},${avgY.toFixed(1)}`,
        );
      } else if (currentSegment.length > 0) {
        pathSegments.push(currentSegment.join(" "));
        currentSegment = [];
      }

      points.push({ index, point, x, avgY, minY });
    }
    if (currentSegment.length > 0) {
      pathSegments.push(currentSegment.join(" "));
    }

    const barWidth = Math.max(4, Math.min(18, slotWidth * 0.48));

    return {
      points,
      pathSegments,
      barWidth,
      thresholdY:
        referenceThreshold != null && referenceThreshold > 0
          ? toY(referenceThreshold)
          : null,
    };
  }, [chartWidth, series, chartMax, referenceThreshold]);

  if (series.length === 0) return null;

  function handleTouch(event: GestureResponderEvent) {
    if (series.length === 0 || chartWidth <= 0) return;
    const x = Math.max(0, Math.min(chartWidth - 0.01, event.nativeEvent.locationX));
    const index = Math.min(
      series.length - 1,
      Math.max(0, Math.floor((x / chartWidth) * series.length)),
    );
    setSelection({ period, index });
  }

  const activePoint =
    selectedIndex !== null ? geometry.points[selectedIndex] ?? null : null;
  const isDense = series.length > 14;
  const midIndex = Math.floor((series.length - 1) / 2);

  return (
    <View className="mt-3 border-t border-border/50 pt-3.5 dark:border-border-dark/50">
      {/* Encabezado limpio */}
      <View className="mb-2 flex-row items-center justify-between gap-2">
        <Text
          maxFontSizeMultiplier={1.12}
          numberOfLines={1}
          className="min-w-0 flex-1 text-xs font-medium text-textSecondary dark:text-textSecondary-dark"
        >
          Historial de presión · {periodSubtitle}
        </Text>

        <Text
          maxFontSizeMultiplier={1.12}
          numberOfLines={1}
          style={{
            color: alertsInPeriod > 0 ? theme.danger : theme.textTertiary,
            fontVariant: ["tabular-nums"],
          }}
          className="shrink-0 text-xs font-semibold"
        >
          {alertsInPeriod > 0
            ? `${alertsInPeriod} ${alertsInPeriod === 1 ? "alerta" : "alertas"}`
            : "Sin alertas"}
        </Text>
      </View>

      {!summaryStats.hasReadings && alertsInPeriod === 0 ? (
        <Text className="py-2 text-xs text-textTertiary dark:text-textTertiary-dark">
          Sin lecturas registradas en este periodo.
        </Text>
      ) : period === "today" ? (
        /* Para "Hoy" (1 bucket): resumen limpio de 3 columnas */
        <View className="flex-row gap-3 pt-1">
          <View className="min-w-0 flex-1">
            <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
              Presión mín.
            </Text>
            <Text
              style={{
                color:
                  summaryStats.minPsi !== null &&
                  referenceThreshold != null &&
                  summaryStats.minPsi <= referenceThreshold
                    ? theme.danger
                    : theme.text,
                fontVariant: ["tabular-nums"],
              }}
              className="mt-0.5 text-sm font-bold"
            >
              {summaryStats.minPsi !== null
                ? `${summaryStats.minPsi.toFixed(2)} PSI`
                : "--"}
            </Text>
          </View>

          <View className="min-w-0 flex-1">
            <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
              Promedio hoy
            </Text>
            <Text
              style={{ fontVariant: ["tabular-nums"] }}
              className="mt-0.5 text-sm font-bold text-text dark:text-text-dark"
            >
              {summaryStats.avgPsi !== null
                ? `${summaryStats.avgPsi.toFixed(2)} PSI`
                : "--"}
            </Text>
          </View>

          <View className="min-w-0 flex-1">
            <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
              Alertas hoy
            </Text>
            <Text
              style={{
                color: alertsInPeriod > 0 ? theme.danger : theme.success,
                fontVariant: ["tabular-nums"],
              }}
              className="mt-0.5 text-sm font-bold"
            >
              {alertsInPeriod}
            </Text>
          </View>
        </View>
      ) : (
        /* Periodos multi-día/mes: línea de presión + barras de alertas interactivas */
        <View>
          <View className="mb-1.5 min-h-[16px] flex-row items-center justify-between gap-2">
            {activePoint ? (
              <>
                <Text
                  maxFontSizeMultiplier={1.1}
                  numberOfLines={1}
                  className="min-w-0 flex-1 text-[11px] text-textSecondary dark:text-textSecondary-dark"
                >
                  <Text className="font-semibold text-text dark:text-text-dark">
                    {formatBucketLabel(activePoint.point.date, period)}
                  </Text>
                  {activePoint.point.avgPsi !== null ? (
                    <>
                      {" · "}
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className="font-semibold text-primary dark:text-primary-dark"
                      >
                        Prom {activePoint.point.avgPsi.toFixed(2)}
                      </Text>
                      {activePoint.point.minPsi !== null && (
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-textTertiary dark:text-textTertiary-dark"
                        >
                          {` · Mín ${activePoint.point.minPsi.toFixed(2)} PSI`}
                        </Text>
                      )}
                    </>
                  ) : (
                    " · Sin lecturas"
                  )}
                  {activePoint.point.alertsCount > 0 && (
                    <Text
                      style={{ color: theme.danger }}
                      className="font-semibold"
                    >
                      {` · ${activePoint.point.alertsCount} ${
                        activePoint.point.alertsCount === 1
                          ? "alerta"
                          : "alertas"
                      }`}
                    </Text>
                  )}
                </Text>
                <TouchableOpacity
                  hitSlop={8}
                  onPress={() => setSelection(null)}
                >
                  <Text className="shrink-0 text-[10px] font-medium text-textTertiary dark:text-textTertiary-dark">
                    Limpiar
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text
                  maxFontSizeMultiplier={1.1}
                  className="text-[11px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {summaryStats.minPsi !== null
                    ? `Mín ${summaryStats.minPsi.toFixed(2)} · Prom ${(summaryStats.avgPsi ?? 0).toFixed(2)} PSI`
                    : "Sin lecturas de presión"}
                </Text>
                <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                  Toca para detallar
                </Text>
              </>
            )}
          </View>

          <View
            style={{ height: CHART_HEIGHT }}
            className="w-full border-b border-border/40 dark:border-border-dark/40"
            onLayout={({ nativeEvent }) => {
              const nextWidth = Math.round(nativeEvent.layout.width);
              if (nextWidth > 0 && nextWidth !== chartWidth) {
                setChartWidth(nextWidth);
              }
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={handleTouch}
            onResponderMove={handleTouch}
          >
            {chartWidth > 0 && (
              <Svg width={chartWidth} height={CHART_HEIGHT}>
                {/* Línea de umbral de referencia */}
                {geometry.thresholdY !== null && (
                  <Line
                    x1={0}
                    y1={geometry.thresholdY}
                    x2={chartWidth}
                    y2={geometry.thresholdY}
                    stroke={theme.warning}
                    strokeOpacity={0.65}
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                )}

                {/* Barras discretas de alertas en los días que tuvieron caídas */}
                {summaryStats.maxAlerts > 0 &&
                  geometry.points.map((p) => {
                    if (p.point.alertsCount <= 0) return null;
                    const barHeight = Math.max(
                      8,
                      Math.round(
                        (p.point.alertsCount / summaryStats.maxAlerts) *
                          (PLOT_HEIGHT * 0.65),
                      ),
                    );
                    const isSelected = selectedIndex === p.index;
                    return (
                      <Rect
                        key={`alert-bar-${p.point.date}`}
                        x={p.x - geometry.barWidth / 2}
                        y={PLOT_TOP + PLOT_HEIGHT - barHeight}
                        width={geometry.barWidth}
                        height={barHeight}
                        rx={3}
                        fill={theme.danger}
                        fillOpacity={isSelected ? 0.45 : 0.22}
                      />
                    );
                  })}

                {/* Curva continua de presión promedio */}
                {geometry.pathSegments.map((segment, index) => (
                  <Path
                    key={`seg-${index}`}
                    d={segment}
                    stroke={theme.primary}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}

                {/* Puntos aislados (cuando solo 1 cubeta tiene lectura) */}
                {geometry.points.map((p) => {
                  if (p.avgY === null) return null;
                  const prevHas =
                    p.index > 0 && geometry.points[p.index - 1].avgY !== null;
                  const nextHas =
                    p.index < geometry.points.length - 1 &&
                    geometry.points[p.index + 1].avgY !== null;
                  if (prevHas || nextHas) return null;
                  return (
                    <Circle
                      key={`single-${p.point.date}`}
                      cx={p.x}
                      cy={p.avgY}
                      r={3.5}
                      fill={theme.primary}
                    />
                  );
                })}

                {/* Puntos rojos en minPsi donde hubo alertas */}
                {geometry.points.map((p) => {
                  if (p.point.alertsCount <= 0 || p.minY === null) return null;
                  return (
                    <Circle
                      key={`alert-dot-${p.point.date}`}
                      cx={p.x}
                      cy={p.minY}
                      r={3.2}
                      fill={theme.danger}
                      stroke={theme.background}
                      strokeWidth={1.2}
                    />
                  );
                })}

                {/* Indicador táctil */}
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
                    {activePoint.avgY !== null && (
                      <Circle
                        cx={activePoint.x}
                        cy={activePoint.avgY}
                        r={4.5}
                        fill={
                          activePoint.point.alertsCount > 0
                            ? theme.danger
                            : theme.primary
                        }
                        stroke={theme.background}
                        strokeWidth={1.75}
                      />
                    )}
                  </>
                )}
              </Svg>
            )}
          </View>

          {/* Etiquetas del eje X */}
          {isDense ? (
            <View className="mt-1 flex-row items-center justify-between">
              <Text
                maxFontSizeMultiplier={1.08}
                className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
              >
                {formatAxisLabel(series[0].date, period)}
              </Text>
              <Text
                maxFontSizeMultiplier={1.08}
                className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
              >
                {formatAxisLabel(series[midIndex].date, period)}
              </Text>
              <Text
                maxFontSizeMultiplier={1.08}
                className="text-[10px] text-textTertiary dark:text-textTertiary-dark"
              >
                {formatAxisLabel(series[series.length - 1].date, period)}
              </Text>
            </View>
          ) : (
            <View className="mt-1 flex-row">
              {series.map((point, index) => {
                const isSelected = selectedIndex === index;
                return (
                  <Text
                    key={point.date}
                    maxFontSizeMultiplier={1.08}
                    numberOfLines={1}
                    className={`flex-1 text-center ${
                      series.length > 9 ? "text-[9px]" : "text-[10px]"
                    } ${
                      isSelected
                        ? "font-semibold text-text dark:text-text-dark"
                        : "text-textTertiary dark:text-textTertiary-dark"
                    }`}
                  >
                    {formatAxisLabel(point.date, period)}
                  </Text>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

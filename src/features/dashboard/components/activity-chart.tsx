import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import { formatQuantity } from "@/core/utils/format";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import type { DashboardDailyPoint, DashboardPeriod } from "../types/dashboard";

export type MovementChartMetric = "sales" | "mortality" | "transfers";

interface ActivityChartProps {
  period: DashboardPeriod;
  series: DashboardDailyPoint[];
  metric: MovementChartMetric;
  color: string;
  totals: {
    sales: number;
    mortality: number;
    transfers: number;
  };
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

function parseBucketDate(raw: string): { year: number; month: number; day: number | null } {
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

  if (period === "year" || day === null) {
    return monthLabel;
  }

  if (period === "7d") {
    const localDate = new Date(year, month - 1, day);
    return WEEKDAY_SHORT[localDate.getDay()] ?? String(day);
  }

  return `${day} ${monthLabel.toLowerCase()}`;
}

const BAR_MAX_HEIGHT = 92;

export default function ActivityChart({
  period,
  series,
  metric,
  color,
  totals,
}: ActivityChartProps) {
  const theme = useTheme();
  const selectionScope = `${period}:${metric}`;
  const [selection, setSelection] = useState<{
    scope: string;
    index: number;
  } | null>(null);

  const selectedIndex =
    selection && selection.scope === selectionScope && selection.index < series.length
      ? selection.index
      : null;

  const { maxValue, peakIndex } = useMemo(() => {
    let max = 0;
    let peak = -1;
    for (let i = 0; i < series.length; i += 1) {
      const value = series[i][metric];
      if (value > max) {
        max = value;
        peak = i;
      }
    }
    return { maxValue: max, peakIndex: peak };
  }, [series, metric]);

  // Para "Hoy" mostramos una comparativa horizontal limpia de los 3 rubros.
  if (period === "today") {
    const todayTotal = totals.sales + totals.mortality + totals.transfers;
    if (todayTotal === 0) {
      return (
        <View className="items-center py-6">
          <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
            Sin movimientos registrados hoy.
          </Text>
        </View>
      );
    }

    const items = [
      { key: "sales", label: "Ventas", value: totals.sales, barColor: theme.info },
      {
        key: "mortality",
        label: "Mortandad",
        value: totals.mortality,
        barColor: theme.danger,
      },
      {
        key: "transfers",
        label: "Traslados",
        value: totals.transfers,
        barColor: theme.success,
      },
    ];
    const maxToday = Math.max(totals.sales, totals.mortality, totals.transfers, 1);

    return (
      <View className="gap-2.5 pt-2">
        {items.map((item) => {
          const widthPct =
            item.value > 0 ? Math.max(4, Math.round((item.value / maxToday) * 100)) : 0;

          return (
            <View key={item.key}>
              <View className="mb-1 flex-row items-center justify-between">
                <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                  {item.label}
                </Text>
                <Text className="text-xs font-semibold tabular-nums text-text dark:text-text-dark">
                  {formatQuantity(item.value)}
                </Text>
              </View>
              <View className="h-2 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
                {widthPct > 0 && (
                  <View
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: item.barColor,
                    }}
                    className="h-full rounded-full"
                  />
                )}
              </View>
            </View>
          );
        })}
      </View>
    );
  }

  if (series.length === 0 || maxValue === 0) {
    return (
      <View className="pt-4">
        <View
          className="flex-row items-end"
          style={{ height: 48, gap: series.length > 15 ? 2 : 6 }}
        >
          {Array.from({ length: Math.min(Math.max(series.length, 7), 14) }, (_, index) => (
            <View
              key={index}
              style={{
                height: 4,
                backgroundColor: theme.backgroundSelected,
              }}
              className="flex-1 rounded-full"
            />
          ))}
        </View>
        <Text className="mt-2.5 text-center text-xs text-textTertiary dark:text-textTertiary-dark">
          Sin registros de esta métrica en el periodo.
        </Text>
      </View>
    );
  }

  const highlightedIndex = selectedIndex ?? (peakIndex >= 0 ? peakIndex : null);
  const highlightedPoint =
    highlightedIndex !== null ? series[highlightedIndex] : null;
  const isDense = series.length > 14;
  const midIndex = Math.floor((series.length - 1) / 2);

  return (
    <View className="pt-2">
      {/* Encabezado discreto con valor seleccionado o pico */}
      <View className="mb-2.5 flex-row items-center justify-between">
        {highlightedPoint ? (
          <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
            {selectedIndex !== null ? "" : "Pico · "}
            <Text className="font-semibold text-text dark:text-text-dark">
              {formatBucketLabel(highlightedPoint.date, period)}
            </Text>
            {" · "}
            <Text
              style={{ color }}
              className="font-semibold tabular-nums"
            >
              {formatQuantity(highlightedPoint[metric])} org.
            </Text>
          </Text>
        ) : (
          <View />
        )}

        <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
          {selectedIndex !== null ? "Toca de nuevo para limpiar" : "Toca una barra"}
        </Text>
      </View>

      {/* Barras verticales interactivas */}
      <View
        className="flex-row items-end border-b border-border/50 pb-1 dark:border-border-dark/50"
        style={{ height: BAR_MAX_HEIGHT + 8, gap: isDense ? 2 : 6 }}
      >
        {series.map((point, index) => {
          const value = point[metric];
          const isSelected = selectedIndex === index;
          const isDimmed = selectedIndex !== null && !isSelected;
          const barHeight =
            value > 0
              ? Math.max(6, Math.round((value / maxValue) * BAR_MAX_HEIGHT))
              : 3;

          const barColor =
            value === 0
              ? theme.backgroundSelected
              : isDimmed
                ? `${color}45`
                : color;

          return (
            <Pressable
              key={point.date}
              accessibilityRole="button"
              accessibilityLabel={`${formatBucketLabel(point.date, period)}: ${value}`}
              onPress={() =>
                setSelection((prev) =>
                  prev && prev.scope === selectionScope && prev.index === index
                    ? null
                    : { scope: selectionScope, index },
                )
              }
              className="h-full flex-1 justify-end"
            >
              <View
                style={{
                  height: barHeight,
                  backgroundColor: barColor,
                  borderTopLeftRadius: isDense ? 3 : 6,
                  borderTopRightRadius: isDense ? 3 : 6,
                  borderBottomLeftRadius: value === 0 ? 2 : 0,
                  borderBottomRightRadius: value === 0 ? 2 : 0,
                }}
                className="w-full"
              />
            </Pressable>
          );
        })}
      </View>

      {/* Etiquetas del eje X */}
      {isDense ? (
        <View className="mt-1.5 flex-row items-center justify-between">
          <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
            {formatAxisLabel(series[0].date, period)}
          </Text>
          <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
            {formatAxisLabel(series[midIndex].date, period)}
          </Text>
          <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
            {formatAxisLabel(series[series.length - 1].date, period)}
          </Text>
        </View>
      ) : (
        <View
          className="mt-1.5 flex-row"
          style={{ gap: isDense ? 2 : 6 }}
        >
          {series.map((point, index) => {
            const isSelected = selectedIndex === index;
            return (
              <Text
                key={point.date}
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
  );
}

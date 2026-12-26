import ScreenLayout from "@/core/components/layout/ScreenLayout";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { formatQuantity } from "@/core/utils/format";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useBatchReport } from "@/features/batches/hooks/use-batches";
import {
  BatchStatus,
  type BatchReport,
  type BatchTimelineEvent,
} from "@/features/batches/types/batch";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, TouchableOpacity, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

function formatShortDate(iso?: string | null): string {
  if (!iso) return "--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year:
      date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

function formatTankTag(tankNumber: number | null): string | null {
  if (tankNumber == null) return null;
  return `T-${String(tankNumber).padStart(2, "0")}`;
}

function getTimelineEventMeta(
  event: BatchTimelineEvent,
  theme: ReturnType<typeof useTheme>,
): { icon: IconName; color: string; title: string } {
  const src = formatTankTag(event.sourceTankNumber);
  const dst = formatTankTag(event.destinationTankNumber);

  switch (event.type) {
    case "stocking":
      return {
        icon: "sprout",
        color: theme.primary,
        title: "Siembra inicial",
      };
    case "transfer_in":
      return {
        icon: "arrow-down-left",
        color: theme.success,
        title: src ? `Ingreso desde ${src}` : "Ingreso por traslado",
      };
    case "transfer_out":
      return {
        icon: "arrow-up-right",
        color: theme.warning,
        title: dst ? `Salida hacia ${dst}` : "Salida por traslado",
      };
    case "sale":
      return {
        icon: "cart-outline",
        color: theme.info,
        title: "Venta",
      };
    case "mortality":
      return {
        icon: "alert-circle-outline",
        color: theme.danger,
        title: "Mortandad",
      };
    case "harvest":
      return {
        icon: "basket-check-outline",
        color: theme.primary,
        title: "Cosecha y cierre",
      };
  }
}

function buildShareMessage(report: BatchReport, farmName?: string): string {
  const { batch, summary } = report;
  const tankLabel = `Tanque ${String(batch.tankNumber).padStart(2, "0")}`;
  const isHarvested = batch.batchesStatus === BatchStatus.HARVESTED;
  const lines = [
    `${farmName?.trim() || "BioGestión"} · ${isHarvested ? "Resumen de cosecha" : "Reporte de lote"}`,
    `${tankLabel} · ${batch.daysInCulture} ${batch.daysInCulture === 1 ? "día" : "días"} de cultivo`,
    `Siembra: ${formatShortDate(batch.stockingDate)}${
      batch.harvestedDate
        ? ` · Cosecha: ${formatShortDate(batch.harvestedDate)}`
        : ""
    }`,
    "",
    `• Supervivencia: ${summary.survivalRate}%`,
    `• Total ingresado: ${formatQuantity(summary.totalAccountedIn)} org.`,
    `• Vendidos: ${formatQuantity(summary.totalSold)} org. (${summary.saleRate}%)`,
    `• Mortandad: ${formatQuantity(summary.totalMortality)} org. (${summary.mortalityRate}%)`,
  ];

  if (summary.totalTransferredOut > 0) {
    lines.push(
      `• Trasladados a otros tanques: ${formatQuantity(summary.totalTransferredOut)} org.`,
    );
  }
  if (!isHarvested && batch.currentQuantity > 0) {
    lines.push(
      `• Población actual: ${formatQuantity(batch.currentQuantity)} org.`,
    );
  }

  return lines.join("\n");
}

function SurvivalRing({
  rate,
  color,
  trackColor,
}: {
  rate: number;
  color: string;
  trackColor: string;
}) {
  const size = 76;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, rate));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center"
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {clamped > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>

      <View className="absolute items-center justify-center px-1">
        <Text
          maxFontSizeMultiplier={1.08}
          numberOfLines={1}
          adjustsFontSizeToFit
          className="text-base font-bold tabular-nums text-text dark:text-text-dark"
        >
          {Math.round(clamped)}%
        </Text>
        <Text
          maxFontSizeMultiplier={1.05}
          numberOfLines={1}
          className="text-[9px] font-medium text-textTertiary dark:text-textTertiary-dark"
        >
          Superviv.
        </Text>
      </View>
    </View>
  );
}

function ReportSkeleton() {
  return (
    <View className="gap-5 pt-2">
      <View className="items-center gap-2">
        <Skeleton className="h-3.5 w-44 rounded-md" />
        <Skeleton className="h-3 w-36 rounded-md" />
      </View>
      <Skeleton className="h-44 w-full rounded-2xl" />
      <View className="gap-3 border-t border-border/60 pt-5 dark:border-border-dark/60">
        <Skeleton className="h-4 w-32 rounded-md" />
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-14 w-full rounded-xl" />
        ))}
      </View>
    </View>
  );
}

export default function BatchReportScreen() {
  const { batchId, justHarvested } = useLocalSearchParams<{
    batchId?: string;
    justHarvested?: string;
  }>();
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const toast = useToast();
  const { user } = useSession();

  const { report, isLoading, error, fetchReport } = useBatchReport(batchId);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isHarvestSummary = justHarvested === "1";

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await fetchReport();
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo actualizar el reporte."),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleShare() {
    if (!report) return;
    try {
      await Share.share({
        message: buildShareMessage(report, user?.farmName),
      });
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo compartir el resumen."),
        type: "error",
      });
    }
  }

  const pageTitle = isHarvestSummary
    ? "Resumen de cosecha"
    : report
      ? `Lote · T-${String(report.batch.tankNumber).padStart(2, "0")}`
      : "Reporte de lote";

  const headerRight = report ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Compartir reporte"
      activeOpacity={0.75}
      onPress={handleShare}
      className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected/80 dark:bg-backgroundElement-dark"
    >
      <MaterialCommunityIcons
        name="share-variant-outline"
        size={18}
        color={theme.primary}
      />
    </TouchableOpacity>
  ) : undefined;

  const isHarvested = report?.batch.batchesStatus === BatchStatus.HARVESTED;
  const survivalRate = report?.summary.survivalRate ?? 0;
  const survivalColor =
    survivalRate < 60
      ? theme.danger
      : survivalRate < 80
        ? theme.warning
        : theme.success;

  return (
    <ScreenLayout
      title={pageTitle}
      headerRight={headerRight}
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      {isLoading && !report ? (
        <ReportSkeleton />
      ) : !report && error ? (
        <EmptyState
          icon="wifi-off"
          title="No se pudo cargar el reporte"
          description={error}
          actionLabel="Reintentar"
          onAction={() => {
            void fetchReport().catch(() => {});
          }}
        />
      ) : report ? (
        <View className="pb-6 pt-1">
          {/* ── Confirmación cuando llega directo de cosechar ── */}
          {isHarvestSummary && (
            <View
              style={{
                borderColor: `${theme.success}40`,
                backgroundColor: `${theme.success}12`,
              }}
              className="mb-4 flex-row items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
            >
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={17}
                color={theme.success}
              />
              <Text className="flex-1 text-xs font-medium text-text dark:text-text-dark">
                Lote cosechado y cerrado. Aquí tienes el balance final del ciclo.
              </Text>
            </View>
          )}

          {/* ── Contexto del lote centrado ── */}
          <View className="mb-5 items-center">
            <View className="flex-row flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <View className="flex-row items-center gap-1.5">
                <View
                  style={{
                    backgroundColor: isHarvested
                      ? theme.textTertiary
                      : theme.success,
                  }}
                  className="h-2 w-2 rounded-full"
                />
                <Text
                  style={{
                    color: isHarvested ? theme.textSecondary : theme.success,
                  }}
                  className="text-xs font-semibold"
                >
                  {isHarvested ? "Cosechado" : "Activo"}
                </Text>
              </View>

              <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                ·
              </Text>
              <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                Tanque {String(report.batch.tankNumber).padStart(2, "0")}
              </Text>
              <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                ·
              </Text>
              <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                {report.batch.daysInCulture}{" "}
                {report.batch.daysInCulture === 1 ? "día" : "días"}
              </Text>
            </View>

            <Text className="mt-1 text-xs text-textTertiary dark:text-textTertiary-dark">
              {formatShortDate(report.batch.stockingDate)}
              {report.batch.harvestedDate
                ? ` → ${formatShortDate(report.batch.harvestedDate)}`
                : " · En curso"}
            </Text>
          </View>

          {/* ── Tarjeta principal de balance del ciclo ── */}
          <View
            style={{
              borderColor: isDark ? theme.border : "rgba(15, 23, 42, 0.05)",
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: isDark ? 0 : 0.05,
              shadowRadius: 10,
              elevation: isDark ? 0 : 2,
            }}
            className="mb-6 rounded-2xl border bg-backgroundElement p-4 dark:bg-backgroundElement-dark"
          >
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                  Total ingresado al lote
                </Text>
                <Text
                  maxFontSizeMultiplier={1.12}
                  className="mt-1 font-bold tracking-tight tabular-nums text-text dark:text-text-dark"
                  style={{ fontSize: 32, lineHeight: 36 }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {formatQuantity(report.summary.totalAccountedIn)}
                </Text>
                <Text className="mt-1 text-xs text-textTertiary dark:text-textTertiary-dark">
                  {report.summary.totalTransferredIn > 0
                    ? `${formatQuantity(report.batch.initialQuantity)} siembra + ${formatQuantity(report.summary.totalTransferredIn)} refuerzo`
                    : `${formatQuantity(report.batch.initialQuantity)} organismos sembrados`}
                </Text>
              </View>

              <SurvivalRing
                rate={survivalRate}
                color={survivalColor}
                trackColor={theme.backgroundSelected}
              />
            </View>

            {/* Desglose de salidas y saldo */}
            <View className="mt-4 flex-row gap-3 border-t border-border/60 pt-3.5 dark:border-border-dark/60">
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-1.5">
                  <View
                    style={{ backgroundColor: theme.info }}
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                  />
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    className="min-w-0 flex-1 text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Vendidos
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  className="mt-1 text-base font-bold tabular-nums text-text dark:text-text-dark"
                >
                  {formatQuantity(report.summary.totalSold)}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  className="text-[11px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {report.summary.saleRate}% del lote
                </Text>
              </View>

              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-1.5">
                  <View
                    style={{ backgroundColor: theme.danger }}
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                  />
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    className="min-w-0 flex-1 text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    Mortandad
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  className="mt-1 text-base font-bold tabular-nums text-text dark:text-text-dark"
                >
                  {formatQuantity(report.summary.totalMortality)}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  className="text-[11px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {report.summary.mortalityRate}% del lote
                </Text>
              </View>

              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-1.5">
                  <View
                    style={{
                      backgroundColor:
                        report.summary.totalTransferredOut > 0
                          ? theme.warning
                          : theme.success,
                    }}
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                  />
                  <Text
                    maxFontSizeMultiplier={1.12}
                    numberOfLines={1}
                    className="min-w-0 flex-1 text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark"
                  >
                    {isHarvested ? "Traslados" : "En tanque"}
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  className="mt-1 text-base font-bold tabular-nums text-text dark:text-text-dark"
                >
                  {formatQuantity(
                    isHarvested
                      ? report.summary.totalTransferredOut
                      : report.batch.currentQuantity,
                  )}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  className="text-[11px] text-textTertiary dark:text-textTertiary-dark"
                >
                  {isHarvested
                    ? "enviados"
                    : report.summary.totalTransferredOut > 0
                      ? `${formatQuantity(report.summary.totalTransferredOut)} trasl.`
                      : "actuales"}
                </Text>
              </View>
            </View>
          </View>

          {/* ── Línea de tiempo completa con saldo acumulado ── */}
          <View className="border-t border-border/60 pt-5 dark:border-border-dark/60">
            <View className="mb-3 flex-row items-baseline justify-between">
              <Text className="text-sm font-semibold text-text dark:text-text-dark">
                Línea de tiempo
              </Text>
              <Text className="text-xs text-textTertiary dark:text-textTertiary-dark">
                {report.summary.movementsCount}{" "}
                {report.summary.movementsCount === 1
                  ? "movimiento"
                  : "movimientos"}
              </Text>
            </View>

            {report.timeline.length === 0 ? (
              <Text className="py-6 text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                Sin eventos registrados en este lote.
              </Text>
            ) : (
              report.timeline.map((event, index) => {
                const isLast = index === report.timeline.length - 1;
                const meta = getTimelineEventMeta(event, theme);
                const showQuantity =
                  event.quantity > 0 || event.direction !== "neutral";
                const signedQuantity =
                  event.direction === "in"
                    ? `+${formatQuantity(event.quantity)}`
                    : event.direction === "out"
                      ? `−${formatQuantity(event.quantity)}`
                      : formatQuantity(event.quantity);

                const quantityColor =
                  event.direction === "in"
                    ? theme.success
                    : event.direction === "out"
                      ? theme.text
                      : theme.textSecondary;

                const subtitleParts: string[] = [];
                if (event.notes?.trim()) {
                  subtitleParts.push(event.notes.trim());
                }
                const dateLabel = formatEventDate(event.date);
                if (dateLabel) {
                  subtitleParts.push(dateLabel);
                }

                return (
                  <View key={event.id} className="flex-row">
                    {/* Columna izquierda: nodo + conector vertical */}
                    <View className="mr-3 items-center" style={{ width: 32 }}>
                      <View
                        style={{ backgroundColor: `${meta.color}16` }}
                        className="h-8 w-8 items-center justify-center rounded-full"
                      >
                        <MaterialCommunityIcons
                          name={meta.icon}
                          size={15}
                          color={meta.color}
                        />
                      </View>
                      {!isLast && (
                        <View className="my-1 w-[1.5px] flex-1 bg-border/70 dark:bg-border-dark/70" />
                      )}
                    </View>

                    {/* Contenido del evento */}
                    <View
                      className={`min-w-0 flex-1 flex-row items-start justify-between ${
                        isLast ? "pb-2" : "pb-5"
                      }`}
                    >
                      <View className="min-w-0 flex-1 pr-3 pt-0.5">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-medium text-text dark:text-text-dark"
                        >
                          {meta.title}
                        </Text>
                        <Text
                          numberOfLines={2}
                          className="mt-0.5 text-xs text-textTertiary dark:text-textTertiary-dark"
                        >
                          {subtitleParts.join(" · ")}
                        </Text>
                      </View>

                      <View className="items-end pt-0.5">
                        {showQuantity && (
                          <Text
                            style={{ color: quantityColor }}
                            className="text-sm font-semibold tabular-nums"
                          >
                            {signedQuantity}
                          </Text>
                        )}
                        <Text className="mt-0.5 text-[11px] tabular-nums text-textTertiary dark:text-textTertiary-dark">
                          Saldo {formatQuantity(event.runningBalance)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      ) : null}
    </ScreenLayout>
  );
}

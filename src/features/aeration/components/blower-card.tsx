import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import BlowerHistorySheet from "@/features/aeration/components/blower-history-sheet";
import SaveIntervalPicker from "@/features/aeration/components/save-interval-picker";
import { SENSOR_MAX_PSI } from "@/features/aeration/constants/aeration.constants";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { memo, useEffect, useState } from "react";
import { Alert, Animated, TouchableOpacity, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { AerationChartReading, UpdateAerationPayload } from "../types/aeration";

interface BlowerCardProps {
  blowerId: string;
  blowerConfigId: string;
  name: string;
  psi: number | null;
  isOnline?: boolean;
  isAlert?: boolean;
  lastReadingTime?: string | number | null;
  threshold: number;
  firmwareVersion?: string | null;
  wifiRssi?: number | null;
  uptimeMs?: number | null;
  saveIntervalSeconds?: number;
  lastSaveAt?: string | null;
  chartReadings?: AerationChartReading[];
  chartError?: boolean;
  isFirst?: boolean;
  onSetThreshold: (blowerId: string, threshold: number) => void;
  onDelete?: (blowerId: string) => void;
  onSaveConfig?: (blowerId: string, updates: UpdateAerationPayload) => void;
}

function formatSaveInterval(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return "--";
  if (seconds >= 3600 && seconds % 3600 === 0) {
    return `${seconds / 3600} h`;
  }
  const mins = Math.round(seconds / 60);
  return `${mins} min`;
}

function formatUptime(uptimeMs?: number | null): string {
  if (uptimeMs == null || !Number.isFinite(uptimeMs) || uptimeMs < 0) return "--";
  const totalMinutes = Math.floor(uptimeMs / 60_000);
  if (totalMinutes < 1) return "<1m";
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

function formatClockTime(value?: string | number | null, withSeconds = false): string {
  if (value == null) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
    hour12: false,
  });
}

type WifiIconName =
  | "wifi-strength-4"
  | "wifi-strength-3"
  | "wifi-strength-2"
  | "wifi-strength-1"
  | "wifi-strength-off-outline";

function getWifiMeta(
  rssi: number | null | undefined,
  theme: ReturnType<typeof useTheme>,
): { icon: WifiIconName; label: string; color: string } {
  if (rssi == null || !Number.isFinite(rssi)) {
    return { icon: "wifi-strength-off-outline", label: "--", color: theme.textTertiary };
  }
  if (rssi >= -60) {
    return { icon: "wifi-strength-4", label: `${rssi} dBm`, color: theme.success };
  }
  if (rssi >= -70) {
    return { icon: "wifi-strength-3", label: `${rssi} dBm`, color: theme.success };
  }
  if (rssi >= -80) {
    return { icon: "wifi-strength-2", label: `${rssi} dBm`, color: theme.warning };
  }
  return { icon: "wifi-strength-1", label: `${rssi} dBm`, color: theme.danger };
}

/** Indicador de estado: pulsa cuando el equipo está en línea; fijo si está sin señal. */
function PulsingDot({ color, active }: { color: string; active: boolean }) {
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      opacity.setValue(0);
      return;
    }

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scale, { toValue: 1.6, duration: 800, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 800, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(scale, { toValue: 1, duration: 0, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1, duration: 0, useNativeDriver: true }),
        ]),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [active, scale, opacity]);

  return (
    <View style={{ width: 12, height: 12 }}>
      {active && (
        <Animated.View
          style={{
            position: "absolute",
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: color,
            transform: [{ scale }],
            opacity,
          }}
        />
      )}
      <View
        style={{
          position: "absolute",
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: color,
          top: 2,
          left: 2,
        }}
      />
    </View>
  );
}

export default memo(function BlowerCard({
  blowerId,
  blowerConfigId,
  name,
  psi,
  isOnline = false,
  isAlert: isAlertProp,
  lastReadingTime,
  threshold,
  firmwareVersion,
  wifiRssi,
  uptimeMs,
  saveIntervalSeconds,
  lastSaveAt,
  chartReadings = [],
  chartError = false,
  isFirst = false,
  onSetThreshold,
  onSaveConfig,
  onDelete,
}: BlowerCardProps) {
  const theme = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isCompactWidth = screenWidth < 360;
  const [selectingSave, setSelectingSave] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const hasReading = psi !== null;
  const isAlert = hasReading && (isAlertProp ?? psi <= threshold);
  const isOffline = !isOnline && !hasReading;
  const isWaitingReading = isOnline && !hasReading;

  const statusLabel: string = isOffline
    ? "Sin señal"
    : isWaitingReading
      ? "Conectado"
      : isAlert
        ? "Bajo umbral"
        : "Normal";

  const statusColor = isOffline
    ? theme.textTertiary
    : isWaitingReading
      ? theme.info
      : isAlert
        ? theme.danger
        : theme.success;

  const psiColor = !hasReading ? theme.textTertiary : isAlert ? theme.danger : theme.success;
  const chartColor = isAlert ? theme.danger : theme.success;

  // Gráfico de tendencia (escala física del sensor: 0 a 5.8 PSI)
  const validReadings = chartReadings.filter((r) => Number.isFinite(r.psi));
  const trendValues = validReadings.map((r) => r.psi);
  const trendMinValues = validReadings.map((r) =>
    Number.isFinite(r.minPsi) ? (r.minPsi as number) : r.psi,
  );
  const trendMaxValues = validReadings.map((r) =>
    Number.isFinite(r.maxPsi) ? (r.maxPsi as number) : r.psi,
  );
  const trendMin = trendMinValues.length > 0 ? Math.min(...trendMinValues) : null;
  const trendMax = trendMaxValues.length > 0 ? Math.max(...trendMaxValues) : null;
  const chartMin = 0;
  const chartMax = Math.max(SENSOR_MAX_PSI, ...trendMaxValues, threshold);
  const range = chartMax - chartMin || 1;
  const thresholdY = 60 - ((threshold - chartMin) / range) * 48;
  const sparkPoints = validReadings.map((reading, index) => {
    const x =
      validReadings.length === 1
        ? 75
        : (index / (validReadings.length - 1)) * 150;
    const y = 60 - ((reading.psi - chartMin) / range) * 48;
    const low = Number.isFinite(reading.minPsi)
      ? (reading.minPsi as number)
      : reading.psi;
    const minY = 60 - ((low - chartMin) / range) * 48;
    return {
      x,
      y,
      minY,
      isAlert: reading.isAlert || (reading.alertsCount ?? 0) > 0,
    };
  });
  const chartPath = sparkPoints
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");

  const wifiMeta = getWifiMeta(wifiRssi, theme);
  const liveTimeText = hasReading ? formatClockTime(lastReadingTime, true) : null;
  const lastSaveText = formatClockTime(lastSaveAt);
  const showSubtitleId = name.trim().toLowerCase() !== blowerId.trim().toLowerCase();

  return (
    <View
      className={`w-full py-5 ${
        isFirst ? "pt-2" : "border-t border-border/70 dark:border-border-dark/70"
      }`}
    >
      {/* ── Encabezado abierto ─────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <PulsingDot color={statusColor} active={!isOffline} />
          <View className="min-w-0 flex-1">
            <Text
              className="truncate text-base font-semibold text-text dark:text-text-dark"
              numberOfLines={1}
            >
              {name}
            </Text>
            {showSubtitleId && (
              <Text
                className="truncate text-[11px] text-textTertiary dark:text-textTertiary-dark"
                numberOfLines={1}
              >
                {blowerId}
              </Text>
            )}
          </View>
        </View>

        <View className="shrink-0 flex-row items-center gap-3">
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            style={{ color: statusColor }}
            className="text-xs font-semibold"
          >
            {statusLabel}
          </Text>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Configurar ${name}`}
            activeOpacity={0.7}
            hitSlop={8}
            onPress={() => setSelectingSave(true)}
          >
            <MaterialCommunityIcons name="cog-outline" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${name}`}
            activeOpacity={0.7}
            hitSlop={8}
            onPress={() => {
              Alert.alert(
                "Eliminar blower",
                `¿Eliminar "${name}" (${blowerId})?`,
                [
                  { text: "Cancelar", style: "cancel" },
                  { text: "Eliminar", style: "destructive", onPress: () => onDelete?.(blowerId) },
                ],
              );
            }}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── PSI + gráfica full-width ────────────────────────────────────── */}
      <View className="mt-4 flex-row items-end gap-3">
        <View className="shrink-0" style={{ maxWidth: isCompactWidth ? "50%" : "48%" }}>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            className="mb-0.5 text-[10px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark"
          >
            Presión actual
          </Text>
          <Text
            maxFontSizeMultiplier={1.1}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            style={{
              color: psiColor,
              fontSize: isCompactWidth ? 42 : 50,
              lineHeight: isCompactWidth ? 46 : 54,
            }}
            className="font-black tracking-tight tabular-nums"
          >
            {psi != null ? Number(psi).toFixed(2) : "--"}
          </Text>
          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
            <Text
              maxFontSizeMultiplier={1.15}
              className="text-[11px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark"
            >
              PSI
            </Text>
            {liveTimeText && liveTimeText !== "--" && (
              <Text
                maxFontSizeMultiplier={1.15}
                className="text-[11px] tabular-nums text-textTertiary dark:text-textTertiary-dark"
              >
                · {liveTimeText}
              </Text>
            )}
          </View>
          {isAlert && (
            <View className="mt-1.5 flex-row items-center gap-1">
              <MaterialCommunityIcons name="alert-circle" size={12} color={theme.danger} />
              <Text
                maxFontSizeMultiplier={1.15}
                numberOfLines={1}
                style={{ color: theme.danger }}
                className="text-[11px] font-semibold"
              >
                Bajo umbral {threshold.toFixed(1)}
              </Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Ver historial completo de presión de ${name}`}
          activeOpacity={0.72}
          onPress={() => setShowHistory(true)}
          className="min-w-0 flex-1"
        >
          <View className="mb-1.5 flex-row items-center justify-between gap-1.5">
            <View className="min-w-0 flex-1 flex-row items-center gap-0.5">
              <Text
                maxFontSizeMultiplier={1.15}
                numberOfLines={1}
                className="text-[10px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark"
              >
                Hoy
              </Text>
              {trendMin !== null && trendMax !== null && (
                <Text
                  maxFontSizeMultiplier={1.12}
                  numberOfLines={1}
                  style={{ fontVariant: ["tabular-nums"] }}
                  className="ml-1 text-[10px] font-medium text-textTertiary dark:text-textTertiary-dark"
                >
                  {trendMin.toFixed(1)}–{trendMax.toFixed(1)}
                </Text>
              )}
            </View>
            <View className="shrink-0 flex-row items-center">
              <Text
                maxFontSizeMultiplier={1.12}
                numberOfLines={1}
                className="text-[10px] font-semibold text-primary dark:text-primary-dark"
              >
                Historial
              </Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={13}
                color={theme.primary}
              />
            </View>
          </View>
          {trendValues.length > 0 ? (
            <Svg width="100%" height={76} viewBox="0 0 160 68">
              {trendValues.length > 1 && (
                <Path
                  d={`${chartPath} L 150 68 L 0 68 Z`}
                  fill={chartColor}
                  opacity={0.12}
                />
              )}
              <Path
                d={`M 0 ${thresholdY} L 150 ${thresholdY}`}
                stroke={theme.textTertiary}
                strokeDasharray="4 4"
                opacity={0.7}
              />
              <Path d={chartPath} stroke={chartColor} strokeWidth={2.5} fill="none" />
              {sparkPoints.length === 1 && (
                <Circle
                  cx={sparkPoints[0].x}
                  cy={sparkPoints[0].y}
                  r={3.5}
                  fill={chartColor}
                />
              )}
              {sparkPoints
                .filter((point) => point.isAlert)
                .map((point, index) => (
                  <Circle
                    key={`spark-alert-${index}`}
                    cx={point.x}
                    cy={point.minY}
                    r={2.8}
                    fill={theme.danger}
                    stroke={theme.background}
                    strokeWidth={1}
                  />
                ))}
            </Svg>
          ) : (
            <View className="h-[76px] items-center justify-center">
              <MaterialCommunityIcons name="chart-line" size={20} color={theme.textTertiary} />
              <Text className="mt-1 text-center text-[10px] text-textTertiary dark:text-textTertiary-dark">
                {chartError ? "Sin datos" : "Toca para ver historial"}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Métricas abiertas en 3 columnas (sin cajitas grises) ────────── */}
      <View className="mt-4 flex-row gap-3">
        <View className="min-w-0 flex-1">
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
          >
            Umbral
          </Text>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            className="mt-0.5 text-sm font-bold tabular-nums text-text dark:text-text-dark"
          >
            {threshold.toFixed(1)} PSI
          </Text>
        </View>

        <View className="min-w-0 flex-1">
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
          >
            Guardado
          </Text>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            className="mt-0.5 text-sm font-bold text-text dark:text-text-dark"
          >
            {formatSaveInterval(saveIntervalSeconds)}
          </Text>
        </View>

        <View className="min-w-0 flex-1">
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark"
          >
            Últ. registro
          </Text>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            className="mt-0.5 text-sm font-bold tabular-nums text-text dark:text-text-dark"
          >
            {lastSaveText}
          </Text>
        </View>
      </View>

      {/* ── Telemetría discreta del ESP32 ───────────────────────────────── */}
      <View className="mt-3 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-2">
        <View className="flex-row items-center gap-1">
          <MaterialCommunityIcons name={wifiMeta.icon} size={14} color={wifiMeta.color} />
          <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
            {wifiMeta.label}
          </Text>
        </View>

        <View className="flex-row items-center gap-1">
          <MaterialCommunityIcons name="timer-outline" size={14} color={theme.textTertiary} />
          <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
            {formatUptime(uptimeMs)}
          </Text>
        </View>

        <View className="flex-row items-center gap-1">
          <MaterialCommunityIcons name="chip" size={14} color={theme.textTertiary} />
          <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
            {firmwareVersion ? `v${firmwareVersion.replace(/^v/i, "")}` : "N/A"}
          </Text>
        </View>
      </View>

      <BlowerHistorySheet
        visible={showHistory}
        blowerConfigId={blowerConfigId}
        blowerName={name}
        threshold={threshold}
        initialTodayReadings={chartReadings}
        onClose={() => setShowHistory(false)}
      />

      <SaveIntervalPicker
        name={name}
        visible={selectingSave}
        currentValue={saveIntervalSeconds ?? 1800}
        threshold={threshold}
        onSelect={(value) => {
          onSaveConfig?.(blowerId, { saveIntervalSeconds: value });
        }}
        onRename={
          onSaveConfig
            ? (nextName) => {
                onSaveConfig(blowerId, { name: nextName });
              }
            : undefined
        }
        onSetThreshold={(value) => onSetThreshold(blowerId, value)}
        onClose={() => setSelectingSave(false)}
      />
    </View>
  );
});
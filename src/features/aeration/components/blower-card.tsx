import StatusPill, { type StatusPillTone } from "@/core/components/ui/status-pill";
import { useTheme } from "@/core/theme/use-theme";
import { logger } from "@/core/utils/logger";
import SaveIntervalPicker from "@/features/aeration/components/save-interval-picker";
import { SENSOR_MAX_PSI } from "@/features/aeration/constants/aeration.constants";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { memo, useEffect, useState } from "react";
import { Alert, Animated, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { getAerationReadingsChartService } from "../services/aeration.service";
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
  scaleFactor?: number | null;
  firmwareVersion?: string | null;
  wifiRssi?: number | null;
  uptimeMs?: number | null;
  saveIntervalSeconds?: number;
  lastSaveAt?: string | null;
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
      ])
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
  scaleFactor,
  firmwareVersion,
  wifiRssi,
  uptimeMs,
  saveIntervalSeconds,
  lastSaveAt,
  onSetThreshold,
  onSaveConfig,
  onDelete,
}: BlowerCardProps) {
  const theme = useTheme();
  const [selectingSave, setSelectingSave] = useState(false);
  const [chartReadings, setChartReadings] = useState<AerationChartReading[]>([]);
  const [chartError, setChartError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadChartReadings() {
      setChartError(false);
      try {
        const readings = await getAerationReadingsChartService("today", blowerConfigId);
        if (active) setChartReadings(readings);
      } catch (error) {
        logger.error(`[Aeration] No se pudo cargar el historial de ${blowerId}:`, error);
        if (active) {
          setChartReadings([]);
          setChartError(true);
        }
      }
    }

    void loadChartReadings();
    return () => { active = false; };
  }, [blowerConfigId, blowerId]);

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
  const statusTone: StatusPillTone = isOffline
    ? "neutral"
    : isWaitingReading
      ? "info"
      : isAlert
        ? "danger"
        : "success";

  // Colores según estado
  const psiColor = !hasReading ? theme.textTertiary : isAlert ? theme.danger : theme.success;
  const dotColor = isOffline
    ? theme.textTertiary
    : isWaitingReading
      ? theme.info
      : isAlert
        ? theme.danger
        : theme.success;
  const chartColor = isAlert ? theme.danger : theme.success;

  // Fondo y borde de la card según estado
  const cardBorderColor = isAlert ? theme.danger : theme.border;
  const cardBgAlert = isAlert ? theme.danger + "08" : "transparent"; // 8/255 ≈ 3% opacidad

  // Gráfico de tendencia (escala física del sensor: 0 a 5.8 PSI)
  const trendValues = chartReadings.map((r) => r.psi).filter(Number.isFinite);
  const trendMin = trendValues.length > 0 ? Math.min(...trendValues) : null;
  const trendMax = trendValues.length > 0 ? Math.max(...trendValues) : null;
  const chartMin = 0;
  const chartMax = Math.max(SENSOR_MAX_PSI, ...trendValues, threshold);
  const range = chartMax - chartMin || 1;
  const thresholdY = 60 - ((threshold - chartMin) / range) * 48;
  const chartPath = trendValues
    .map((value, index) => {
      const x = trendValues.length === 1 ? 55 : (index / (trendValues.length - 1)) * 150;
      const y = 60 - ((value - chartMin) / range) * 48;
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");

  const wifiMeta = getWifiMeta(wifiRssi, theme);
  const liveTimeText = hasReading ? formatClockTime(lastReadingTime, true) : null;
  const lastSaveText = formatClockTime(lastSaveAt);
  const showSubtitleId = name.trim().toLowerCase() !== blowerId.trim().toLowerCase();

  return (
    <View
      style={{ borderColor: cardBorderColor, backgroundColor: cardBgAlert }}
      className="w-full overflow-hidden rounded-2xl border bg-backgroundElement dark:bg-backgroundElement-dark"
    >
      {/* ── Encabezado ──────────────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3 dark:border-border-dark">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <PulsingDot color={dotColor} active={!isOffline} />
          <View className="min-w-0 flex-1">
            <Text className="truncate text-sm font-semibold text-text dark:text-text-dark" numberOfLines={1}>
              {name}
            </Text>
            {showSubtitleId && (
              <Text className="truncate text-[11px] text-textTertiary dark:text-textTertiary-dark" numberOfLines={1}>
                {blowerId}
              </Text>
            )}
          </View>
        </View>

        <View className="ml-3 flex-row items-center gap-3">
          <StatusPill label={statusLabel} tone={statusTone} />

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Configurar ${name}`}
            activeOpacity={0.7}
            hitSlop={6}
            onPress={() => setSelectingSave(true)}
          >
            <MaterialCommunityIcons name="cog-outline" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${name}`}
            activeOpacity={0.7}
            hitSlop={6}
            onPress={() => {
              Alert.alert(
                "Eliminar blower",
                `¿Eliminar "${name}" (${blowerId})?`,
                [
                  { text: "Cancelar", style: "cancel" },
                  { text: "Eliminar", style: "destructive", onPress: () => onDelete?.(blowerId) },
                ]
              );
            }}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Cuerpo ──────────────────────────────────────────────────────── */}
      <View className="px-4 pt-4 pb-3">

        {/* PSI + gráfica en la misma fila */}
        <View className="flex-row items-end gap-3">

          {/* Valor de PSI — elemento dominante */}
          <View className="shrink-0">
            <Text className="mb-0.5 text-[10px] uppercase tracking-[1.5px] text-textSecondary dark:text-textSecondary-dark">
              Presión actual
            </Text>
            <Text
              style={{ color: psiColor, fontSize: 52, lineHeight: 56 }}
              className="font-black tracking-tight"
            >
              {psi != null ? Number(psi).toFixed(2) : "--"}
            </Text>
            <View className="flex-row items-center gap-2">
              <Text className="text-[10px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
                PSI
              </Text>
              {liveTimeText && liveTimeText !== "--" && (
                <View className="flex-row items-center gap-1">
                  <MaterialCommunityIcons name="clock-outline" size={11} color={theme.textTertiary} />
                  <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
                    {liveTimeText}
                  </Text>
                </View>
              )}
            </View>
            {isAlert && (
              <View className="mt-1.5 flex-row items-center gap-1">
                <MaterialCommunityIcons name="alert-circle" size={12} color={theme.danger} />
                <Text style={{ color: theme.danger }} className="text-[10px] font-semibold">
                  Bajo umbral {threshold.toFixed(1)}
                </Text>
              </View>
            )}
          </View>

          {/* Gráfica de tendencia */}
          <View className="min-w-0 flex-1">
            <View className="mb-1.5 flex-row items-center justify-between gap-2">
              <Text className="text-[10px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
                Tendencia hoy
              </Text>
              {trendMin !== null && trendMax !== null && (
                <Text className="text-[10px] font-medium text-textTertiary dark:text-textTertiary-dark">
                  {trendMin.toFixed(1)}–{trendMax.toFixed(1)}
                </Text>
              )}
            </View>
            {trendValues.length > 0 ? (
              <Svg width="100%" height={72} viewBox="0 0 160 68">
                {/* Área bajo la línea */}
                {trendValues.length > 1 && (
                  <Path
                    d={`${chartPath} L 150 68 L 0 68 Z`}
                    fill={chartColor}
                    opacity={0.12}
                  />
                )}
                {/* Línea de umbral */}
                <Path
                  d={`M 0 ${thresholdY} L 150 ${thresholdY}`}
                  stroke={theme.textTertiary}
                  strokeDasharray="4 4"
                  opacity={0.8}
                />
                {/* Línea de datos */}
                <Path d={chartPath} stroke={chartColor} strokeWidth={2.5} fill="none" />
                {trendValues.length === 1 && (
                  <Circle
                    cx={75}
                    cy={60 - ((trendValues[0] - chartMin) / range) * 48}
                    r={3.5}
                    fill={chartColor}
                  />
                )}
              </Svg>
            ) : (
              <View className="h-[72px] items-center justify-center">
                <MaterialCommunityIcons name="chart-line" size={20} color={theme.textTertiary} />
                <Text className="mt-1 text-center text-[10px] text-textTertiary dark:text-textTertiary-dark">
                  {chartError ? "Sin datos" : "Sin lecturas"}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* ── Chips de configuración y registro ───────────────────────── */}
        <View className="mt-3 flex-row gap-2 border-t border-border pt-3 dark:border-border-dark">
          <View className="flex-1 rounded-xl bg-backgroundSelected px-3 py-2 dark:bg-backgroundSelected-dark">
            <Text className="text-[9px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              Umbral
            </Text>
            <Text className="mt-0.5 text-sm font-bold text-text dark:text-text-dark">
              {threshold.toFixed(1)} PSI
            </Text>
          </View>

          <View className="flex-1 rounded-xl bg-backgroundSelected px-3 py-2 dark:bg-backgroundSelected-dark">
            <Text className="text-[9px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              Guardado
            </Text>
            <Text className="mt-0.5 text-sm font-bold text-text dark:text-text-dark">
              {formatSaveInterval(saveIntervalSeconds)}
            </Text>
          </View>

          <View className="flex-1 rounded-xl bg-backgroundSelected px-3 py-2 dark:bg-backgroundSelected-dark">
            <Text className="text-[9px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              Últ. registro
            </Text>
            <Text className="mt-0.5 text-sm font-bold text-text dark:text-text-dark">
              {lastSaveText}
            </Text>
          </View>
        </View>

        {/* ── Telemetría del dispositivo (ESP32) ──────────────────────── */}
        <View className="mt-2.5 flex-row items-center justify-between border-t border-border/60 pt-2.5 dark:border-border-dark/60">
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
      </View>

      <SaveIntervalPicker
        name={name}
        visible={selectingSave}
        currentValue={saveIntervalSeconds ?? 1800}
        threshold={threshold}
        scaleFactor={scaleFactor}
        onSelect={(value) => { onSaveConfig?.(blowerId, { saveIntervalSeconds: value }); }}
        onSetThreshold={(value) => onSetThreshold(blowerId, value)}
        onSetScaleFactor={
          onSaveConfig
            ? (value) => onSaveConfig(blowerId, { scaleFactor: value })
            : undefined
        }
        onClose={() => setSelectingSave(false)}
      />
    </View>
  );
});
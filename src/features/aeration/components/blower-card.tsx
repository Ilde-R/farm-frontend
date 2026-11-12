import StatusPill, { type StatusPillTone } from "@/core/components/ui/status-pill";
import { useTheme } from "@/core/theme/use-theme";
import { logger } from "@/core/utils/logger";
import SaveIntervalPicker from "@/features/aeration/components/save-interval-picker";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { memo, useEffect, useRef, useState } from "react";
import { Alert, Animated, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { getAerationReadingsChartService } from "../services/aeration.service";
import type { AerationChartReading, UpdateAerationPayload } from "../types/aeration";

interface BlowerCardProps {
  blowerId: string;
  blowerConfigId: string;
  name: string;
  psi: number | null;
  threshold: number;
  firmwareVersion?: string;
  saveIntervalSeconds?: number;
  onSetThreshold: (blowerId: string, threshold: number) => void;
  onDelete?: (blowerId: string) => void;
  onSaveConfig?: (blowerId: string, updates: UpdateAerationPayload) => void;
}

/** Indicador de "live" pulsante: punto verde (normal) o rojo (alerta). */
function PulsingDot({ color }: { color: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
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
  }, [scale, opacity]);

  return (
    <View style={{ width: 12, height: 12 }}>
      {/* Aro exterior pulsante */}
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
      {/* Punto central fijo */}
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
  threshold,
  firmwareVersion,
  saveIntervalSeconds,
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

  const isAlert = psi !== null && psi <= threshold;
  const isOffline = psi === null;
  const statusLabel: string = isOffline ? "Sin señal" : isAlert ? "Bajo umbral" : "Normal";
  const statusTone: StatusPillTone = isOffline ? "neutral" : isAlert ? "danger" : "success";

  // Colores según estado
  const psiColor = isOffline ? theme.textTertiary : isAlert ? theme.danger : theme.success;
  const dotColor = isOffline ? theme.textTertiary : isAlert ? theme.danger : theme.success;
  const chartColor = isAlert ? theme.danger : theme.success;

  // Fondo y borde de la card según estado
  const cardBorderColor = isAlert ? theme.danger : theme.border;
  const cardBgAlert = isAlert ? theme.danger + "08" : "transparent"; // 8/255 ≈ 3% opacidad

  // Gráfico de tendencia
  const trendValues = chartReadings.map((r) => r.psi).filter(Number.isFinite);
  const chartMax = Math.max(...trendValues, threshold + 1, 2.5);
  const chartMin = Math.min(...trendValues, 0, threshold - 0.5);
  const range = chartMax - chartMin || 1;
  const thresholdY = 60 - ((threshold - chartMin) / range) * 48;
  const chartPath = trendValues
    .map((value, index) => {
      const x = trendValues.length === 1 ? 55 : (index / (trendValues.length - 1)) * 150;
      const y = 60 - ((value - chartMin) / range) * 48;
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");

  return (
    <View
      style={{ borderColor: cardBorderColor, backgroundColor: cardBgAlert }}
      className="w-full overflow-hidden rounded-2xl border bg-backgroundElement dark:bg-backgroundElement-dark"
    >
      {/* ── Encabezado ──────────────────────────────────────────────────── */}
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3 dark:border-border-dark">
        <View className="flex-1 flex-row items-center gap-2 min-w-0">
          <PulsingDot color={dotColor} />
          <Text className="flex-1 truncate text-sm font-semibold text-text dark:text-text-dark" numberOfLines={1}>
            {name}
          </Text>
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
            <Text className="text-[10px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              PSI
            </Text>
            {isAlert && (
              <View className="mt-1.5 flex-row items-center gap-1">
                <MaterialCommunityIcons name="alert-circle" size={12} color={theme.danger} />
                <Text style={{ color: theme.danger }} className="text-[10px] font-semibold">
                  Bajo umbral {threshold.toFixed(1)}
                </Text>
              </View>
            )}
          </View>

          {/* Gráfica de tendencia — más grande y sin recuadro gris propio */}
          <View className="min-w-0 flex-1">
            <Text className="mb-1.5 text-[10px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              Tendencia hoy
            </Text>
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

        {/* ── Chips de configuración ──────────────────────────────────── */}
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
              {saveIntervalSeconds ? `${saveIntervalSeconds / 60} min` : "--"}
            </Text>
          </View>

          <View className="flex-1 rounded-xl bg-backgroundSelected px-3 py-2 dark:bg-backgroundSelected-dark">
            <Text className="text-[9px] uppercase tracking-[1.3px] text-textSecondary dark:text-textSecondary-dark">
              Firmware
            </Text>
            <Text className="mt-0.5 text-sm font-bold text-text dark:text-text-dark">
              {firmwareVersion ?? "N/A"}
            </Text>
          </View>
        </View>
      </View>

      <SaveIntervalPicker
        name={name}
        visible={selectingSave}
        currentValue={saveIntervalSeconds ?? 1800}
        threshold={threshold}
        onSelect={(value) => { onSaveConfig?.(blowerId, { saveIntervalSeconds: value }); }}
        onSetThreshold={(value) => onSetThreshold(blowerId, value)}
        onClose={() => setSelectingSave(false)}
      />
    </View>
  );
});
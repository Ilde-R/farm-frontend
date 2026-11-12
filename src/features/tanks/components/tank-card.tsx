import { useTheme } from "@/core/theme/use-theme";
import { TANK_STATUS_CONFIG } from "@/features/tanks/constants/tank.constants";
import { TankStatus } from "@/features/tanks/types/tank";
import { getDaysInCulture } from "@/features/tanks/utils/tank-list";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { memo } from "react";
import { Text, TouchableOpacity, useWindowDimensions, View } from "react-native";

type TankCardProps = {
  tankNumber: number;
  tankStatus?: TankStatus | string;
  currentQuantity?: number;
  initialQuantity?: number;
  stockingDate?: string;
  onPress?: () => void;
  size?: number;
  highlighted?: boolean;
  shape?: "rectangle" | "circle";
};

export function getTankCardSize(screenWidth: number) {
  const contentWidth = Math.min(screenWidth, 768) - 32;
  return Math.min(contentWidth / 2 - 8, 195);
}

export default memo(function TankCard({
  tankNumber,
  tankStatus = TankStatus.ACTIVE,
  currentQuantity,
  initialQuantity,
  stockingDate,
  onPress,
  size,
  highlighted = false,
  shape = "rectangle",
}: TankCardProps) {
  const theme = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const cardSize = size ?? getTankCardSize(screenWidth);

  const daysInCulture = getDaysInCulture(stockingDate);
  const displayStatus =
    TANK_STATUS_CONFIG[tankStatus as TankStatus]?.label || String(tankStatus);

  const isActive = tankStatus === TankStatus.ACTIVE;
  const isMaintenance = tankStatus === TankStatus.MAINTENANCE;
  const isEmpty = tankStatus === TankStatus.EMPTY || (!isActive && !isMaintenance);

  // Tasa de supervivencia
  const survivalRate =
    isActive && currentQuantity != null && initialQuantity != null && initialQuantity > 0
      ? Math.min(100, Math.max(0, Math.round((currentQuantity / initialQuantity) * 100)))
      : null;

  // Estado y colores sutiles
  const statusColor = isActive
    ? theme.success
    : isMaintenance
    ? theme.warning
    : theme.textTertiary;

  const statusBg = isActive
    ? theme.success + "14"
    : isMaintenance
    ? theme.warning + "14"
    : theme.backgroundSelected;

  // ── Modo Círculo (Nodo de Mapa de Traslados) ──────────────────────────────────
  if (shape === "circle") {
    const isSelected = highlighted;
    const ringBorderColor = isSelected
      ? theme.primary
      : isActive
      ? theme.success
      : isMaintenance
      ? theme.warning
      : theme.border;

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        accessibilityRole={onPress ? "button" : "image"}
        accessibilityLabel={`Tanque ${tankNumber}, ${displayStatus}`}
        style={{
          width: cardSize,
          height: cardSize,
          borderColor: isSelected ? theme.primary : theme.border,
        }}
        className={`relative items-center justify-between rounded-full border bg-backgroundElement p-3 dark:bg-backgroundElement-dark ${
          isSelected ? "border-2" : ""
        }`}
      >
        {/* Anillo interior concéntrico técnico */}
        <View
          style={{
            borderColor: ringBorderColor,
            opacity: isSelected ? 0.35 : 0.18,
          }}
          className="absolute inset-2 rounded-full border"
        />

        {/* 1. Header: Placa de tanque */}
        <View className="items-center pt-1">
          <View
            style={{
              backgroundColor: isSelected
                ? theme.primary + "18"
                : theme.backgroundSelected,
            }}
            className="rounded-full px-2.5 py-0.5"
          >
            <Text
              style={{
                color: isSelected ? theme.primary : theme.textSecondary,
              }}
              className="text-[11px] font-bold tracking-wider"
            >
              T-{String(tankNumber).padStart(2, "0")}
            </Text>
          </View>
        </View>

        {/* 2. Centro: Población viva disponible para transferir */}
        <View className="items-center justify-center my-auto px-1">
          {isActive ? (
            <>
              <Text
                className="font-bold tracking-tight text-text dark:text-text-dark text-center"
                style={{ fontSize: 19, lineHeight: 23 }}
                numberOfLines={1}
              >
                {currentQuantity != null
                  ? currentQuantity.toLocaleString("es-MX")
                  : "--"}
              </Text>
              <Text className="text-[9px] uppercase font-medium tracking-wider text-textSecondary dark:text-textSecondary-dark">
                organismos
              </Text>
            </>
          ) : isEmpty ? (
            <View className="items-center">
              <Text className="text-xs font-semibold text-textTertiary dark:text-textTertiary-dark">
                Disponible
              </Text>
              <Text className="text-[9px] text-textTertiary dark:text-textTertiary-dark">
                0 org.
              </Text>
            </View>
          ) : (
            <View className="items-center">
              <Text className="text-xs font-semibold text-warning">
                Mant.
              </Text>
              <Text className="text-[9px] text-textTertiary dark:text-textTertiary-dark">
                Bloqueado
              </Text>
            </View>
          )}
        </View>

        {/* 3. Footer: Pastilla de estado */}
        <View className="pb-1">
          <View
            style={{ backgroundColor: statusBg }}
            className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
          >
            <View
              style={{ backgroundColor: statusColor }}
              className="h-1.5 w-1.5 rounded-full"
            />
            <Text
              style={{ color: statusColor }}
              className="text-[9px] font-semibold"
            >
              {displayStatus}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // ── Modo Minimalista Funcional (Grid principal) ──────────────────────────────
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : "image"}
      accessibilityLabel={`Tanque ${tankNumber}, ${displayStatus}`}
      style={{
        width: cardSize,
        borderColor: highlighted ? theme.primary : theme.border,
      }}
      className={`rounded-2xl border bg-backgroundElement p-3.5 dark:bg-backgroundElement-dark ${
        highlighted ? "border-primary" : ""
      }`}
    >
      {/* 1. Header: Número + Pastilla de estado sobria */}
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-bold tracking-tight text-text dark:text-text-dark">
          Tanque {String(tankNumber).padStart(2, "0")}
        </Text>

        <View
          style={{ backgroundColor: statusBg }}
          className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
        >
          <View
            style={{ backgroundColor: statusColor }}
            className="h-1.5 w-1.5 rounded-full"
          />
          <Text
            style={{ color: statusColor }}
            className="text-[10px] font-semibold"
          >
            {displayStatus}
          </Text>
        </View>
      </View>

      {/* 2. Contenido según estado: Aprovechamiento limpio del espacio */}
      {isActive ? (
        <View className="mt-2.5">
          {/* Métrica principal: Biomasa */}
          <Text
            className="font-bold tracking-tight text-text dark:text-text-dark"
            style={{ fontSize: 24, lineHeight: 28 }}
          >
            {currentQuantity != null ? currentQuantity.toLocaleString("es-MX") : "--"}
          </Text>
          <Text className="text-[10px] uppercase font-medium text-textSecondary dark:text-textSecondary-dark">
            organismos vivos
          </Text>

          {/* Supervivencia con barra de progreso ultra-fina (2px) */}
          {survivalRate != null && (
            <View className="mt-2.5">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
                  Supervivencia
                </Text>
                <Text className="text-[10px] font-semibold text-text dark:text-text-dark">
                  {survivalRate}%
                </Text>
              </View>
              <View className="h-1 w-full rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark overflow-hidden">
                <View
                  style={{
                    width: `${survivalRate}%`,
                    backgroundColor: survivalRate >= 80 ? theme.success : theme.warning,
                  }}
                  className="h-full rounded-full"
                />
              </View>
            </View>
          )}

          {/* Días de cultivo */}
          <View className="mt-2.5 flex-row items-center justify-between border-t border-border/50 pt-2 dark:border-border-dark/50">
            <Text className="text-[10px] text-textSecondary dark:text-textSecondary-dark">
              Tiempo cultivo
            </Text>
            <Text className="text-[10px] font-medium text-text dark:text-text-dark">
              {daysInCulture != null ? `${daysInCulture} días` : "Sin fecha"}
            </Text>
          </View>
        </View>
      ) : isEmpty ? (
        <View className="mt-3 py-1">
          <Text className="text-sm font-semibold text-textSecondary dark:text-textSecondary-dark">
            Disponible
          </Text>
          <Text className="mt-0.5 text-[11px] text-textTertiary dark:text-textTertiary-dark">
            Estanque libre sin lote
          </Text>

          <View className="mt-4 flex-row items-center gap-1 border-t border-border/50 pt-2 dark:border-border-dark/50">
            <MaterialCommunityIcons name="plus-circle-outline" size={13} color={theme.primary} />
            <Text className="text-[11px] font-medium text-primary">
              Iniciar siembra
            </Text>
          </View>
        </View>
      ) : (
        <View className="mt-3 py-1">
          <Text className="text-sm font-semibold text-warning">
            Mantenimiento
          </Text>
          <Text className="mt-0.5 text-[11px] text-textTertiary dark:text-textTertiary-dark">
            En revisión técnica
          </Text>

          <View className="mt-4 border-t border-border/50 pt-2 dark:border-border-dark/50">
            <Text className="text-[10px] text-textTertiary dark:text-textTertiary-dark">
              No disponible para siembra
            </Text>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
});

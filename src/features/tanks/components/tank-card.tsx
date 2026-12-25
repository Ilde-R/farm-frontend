import { useColorScheme, useTheme } from "@/core/theme/use-theme";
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
  onQuickSow?: () => void;
  size?: number;
  highlighted?: boolean;
  shape?: "rectangle" | "circle";
};

const METER_SEGMENTS = 12;

export function getTankCardSize(screenWidth: number) {
  const contentWidth = Math.min(screenWidth, 768) - 32;
  return Math.min(contentWidth / 2 - 6, 196);
}

function SegmentedMeter({
  label,
  percent,
  activeColor,
  inactiveColor,
  percentColor,
}: {
  label: string;
  percent: number;
  activeColor: string;
  inactiveColor: string;
  percentColor: string;
}) {
  const filledCount = Math.round((percent / 100) * METER_SEGMENTS);

  return (
    <View>
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-[10px] font-medium text-textSecondary dark:text-textSecondary-dark">
          {label}
        </Text>
        <Text
          style={{ color: percentColor }}
          className="text-[11px] font-semibold tabular-nums"
        >
          {percent}%
        </Text>
      </View>
      <View className="flex-row items-center gap-[3px]">
        {Array.from({ length: METER_SEGMENTS }, (_, index) => (
          <View
            key={index}
            style={{
              height: 10,
              borderRadius: 2,
              backgroundColor: index < filledCount ? activeColor : inactiveColor,
            }}
            className="flex-1"
          />
        ))}
      </View>
    </View>
  );
}

export default memo(function TankCard({
  tankNumber,
  tankStatus = TankStatus.ACTIVE,
  currentQuantity,
  initialQuantity,
  stockingDate,
  onPress,
  onQuickSow,
  size,
  highlighted = false,
  shape = "rectangle",
}: TankCardProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const { width: screenWidth } = useWindowDimensions();
  const cardSize = size ?? getTankCardSize(screenWidth);

  const daysInCulture = getDaysInCulture(stockingDate);
  const displayStatus =
    TANK_STATUS_CONFIG[tankStatus as TankStatus]?.label || String(tankStatus);

  const isActive = tankStatus === TankStatus.ACTIVE;
  const isMaintenance = tankStatus === TankStatus.MAINTENANCE;
  const isEmpty = tankStatus === TankStatus.EMPTY || (!isActive && !isMaintenance);

  const shortStatusLabel = isActive
    ? "Activo"
    : isMaintenance
      ? "Mant."
      : "Vacío";

  // Tasa de supervivencia
  const survivalRate =
    isActive && currentQuantity != null && initialQuantity != null && initialQuantity > 0
      ? Math.min(100, Math.max(0, Math.round((currentQuantity / initialQuantity) * 100)))
      : null;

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
        <View className="my-auto items-center justify-center px-1">
          {isActive ? (
            <>
              <Text
                className="text-center font-bold tracking-tight text-text dark:text-text-dark"
                style={{ fontSize: 19, lineHeight: 23 }}
                numberOfLines={1}
              >
                {currentQuantity != null
                  ? currentQuantity.toLocaleString("es-MX")
                  : "--"}
              </Text>
              <Text className="text-[9px] font-medium uppercase tracking-wider text-textSecondary dark:text-textSecondary-dark">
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
              <Text className="text-xs font-semibold text-warning dark:text-warning-dark">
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

  // ── Modo Minimalista (Index de Tanques) ───────────────────────────────────────
  const meterColor =
    survivalRate !== null && survivalRate < 80 ? theme.warning : theme.success;

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole={onPress ? "button" : "image"}
      accessibilityLabel={`Tanque ${tankNumber}, ${displayStatus}`}
      style={{
        width: cardSize,
        minHeight: 152,
        borderColor: highlighted
          ? theme.primary
          : isDark
            ? theme.border
            : "rgba(15, 23, 42, 0.05)",
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: isDark ? 0 : 0.05,
        shadowRadius: 10,
        elevation: isDark ? 0 : 2,
      }}
      className="justify-between rounded-2xl border bg-backgroundElement p-4 dark:bg-backgroundElement-dark"
    >
      {/* 1. Fila superior: Nombre + estado minimalista (• Activo) */}
      <View className="flex-row items-center justify-between gap-1">
        <Text
          className="text-[13px] font-semibold tracking-tight text-text dark:text-text-dark"
          numberOfLines={1}
        >
          Tanque {String(tankNumber).padStart(2, "0")}
        </Text>

        <View className="flex-row items-center gap-1">
          <View
            style={{ backgroundColor: statusColor }}
            className="h-1.5 w-1.5 rounded-full"
          />
          <Text
            style={{ color: statusColor }}
            className="text-[11px] font-medium"
            numberOfLines={1}
          >
            {shortStatusLabel}
          </Text>
        </View>
      </View>

      {/* 2. Contenido central */}
      {isActive ? (
        <View className="my-3">
          <Text
            className="font-bold tracking-tight text-text dark:text-text-dark"
            style={{ fontSize: 26, lineHeight: 30 }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {currentQuantity != null ? currentQuantity.toLocaleString("es-MX") : "--"}
          </Text>
          <Text
            className="mt-0.5 text-[11px] text-textSecondary dark:text-textSecondary-dark"
            numberOfLines={1}
          >
            {daysInCulture != null
              ? `org · ${daysInCulture} ${daysInCulture === 1 ? "día" : "días"}`
              : "organismos"}
          </Text>
        </View>
      ) : isEmpty ? (
        <View className="my-3">
          <Text className="text-[15px] font-medium text-textTertiary dark:text-textTertiary-dark">
            Disponible
          </Text>
        </View>
      ) : (
        <View className="my-3">
          <Text className="text-[15px] font-medium text-warning dark:text-warning-dark">
            En revisión
          </Text>
        </View>
      )}

      {/* 3. Base de la tarjeta */}
      {isActive ? (
        survivalRate != null ? (
          <SegmentedMeter
            label="Supervivencia"
            percent={survivalRate}
            activeColor={meterColor}
            inactiveColor={theme.backgroundSelected}
            percentColor={survivalRate < 80 ? theme.warning : theme.text}
          />
        ) : (
          <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
            Sin lote activo
          </Text>
        )
      ) : isEmpty ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onQuickSow ?? onPress}
          hitSlop={8}
          className="flex-row items-center gap-1 self-start"
        >
          <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
            Sembrar
          </Text>
          <MaterialCommunityIcons
            name="arrow-right"
            size={13}
            color={theme.primary}
          />
        </TouchableOpacity>
      ) : (
        <Text className="text-[11px] text-textTertiary dark:text-textTertiary-dark">
          Fuera de servicio
        </Text>
      )}
    </TouchableOpacity>
  );
});

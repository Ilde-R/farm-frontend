import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import EmptyState from "@/core/components/ui/empty-state";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import {
  DEFAULT_SCALE_FACTOR,
  SCALE_FACTOR_MAX,
  SCALE_FACTOR_MIN,
} from "@/features/aeration/constants/aeration.constants";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import { updateAerationConfigService } from "@/features/aeration/services/aeration.service";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useMemo, useState } from "react";
import { Alert, TouchableOpacity, View } from "react-native";

interface CalibrationRowProps {
  blowerId: string;
  name: string;
  currentScaleFactor: number;
  livePsi: number | null;
  isFirst: boolean;
  onSaved: (blowerId: string, scaleFactor: number) => void;
}

function CalibrationRow({
  blowerId,
  name,
  currentScaleFactor,
  livePsi,
  isFirst,
  onSaved,
}: CalibrationRowProps) {
  const toast = useToast();
  const [input, setInput] = useState(() => String(currentScaleFactor));
  const [prevFactor, setPrevFactor] = useState(currentScaleFactor);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (prevFactor !== currentScaleFactor) {
    setPrevFactor(currentScaleFactor);
    setInput(String(currentScaleFactor));
  }

  const parsedValue = Number(input.replace(",", "."));
  const roundedValue = Number.isFinite(parsedValue)
    ? Math.round(parsedValue * 100) / 100
    : NaN;
  const hasChanged =
    Number.isFinite(roundedValue) && roundedValue !== currentScaleFactor;

  async function persistScaleFactor(nextValue: number) {
    setSaving(true);
    try {
      const updated = await updateAerationConfigService(blowerId, {
        scaleFactor: nextValue,
      });
      const savedValue = updated.scaleFactor ?? nextValue;
      onSaved(blowerId, savedValue);
      toast.show({
        message: `Calibración de "${name}" actualizada a ${savedValue.toFixed(2)}.`,
        type: "success",
      });
    } catch (err) {
      toast.show({
        message: getErrorMessage(err, "No se pudo guardar la calibración."),
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function confirmAndSave(nextValue: number) {
    if (
      !Number.isFinite(nextValue) ||
      nextValue < SCALE_FACTOR_MIN ||
      nextValue > SCALE_FACTOR_MAX
    ) {
      setError(`Debe estar entre ${SCALE_FACTOR_MIN} y ${SCALE_FACTOR_MAX}.`);
      return;
    }

    setError("");
    Alert.alert(
      "Confirmar calibración",
      `¿Cambiar el factor de escala de "${name}" de ${currentScaleFactor.toFixed(2)} a ${nextValue.toFixed(2)}?\n\nEsto modificará las lecturas de presión (PSI) del sensor.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Guardar",
          onPress: () => {
            void persistScaleFactor(nextValue);
          },
        },
      ],
    );
  }

  return (
    <View
      className={`py-5 ${
        isFirst ? "pt-2" : "border-t border-border/60 dark:border-border-dark/60"
      }`}
    >
      <View className="mb-3.5 flex-row items-baseline justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text
            className="truncate text-base font-semibold text-text dark:text-text-dark"
            numberOfLines={1}
          >
            {name}
          </Text>
          <Text
            className="truncate text-xs text-textTertiary dark:text-textTertiary-dark"
            numberOfLines={1}
          >
            {blowerId}
          </Text>
        </View>

        <View className="items-end">
          <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
            En vivo
          </Text>
          <Text className="text-base font-bold tabular-nums text-text dark:text-text-dark">
            {livePsi != null ? `${livePsi.toFixed(2)} PSI` : "--"}
          </Text>
        </View>
      </View>

      <TextField
        label={`Factor de escala (${SCALE_FACTOR_MIN} – ${SCALE_FACTOR_MAX})`}
        placeholder="1.0"
        value={input}
        error={error || undefined}
        onChangeText={(value) => {
          setInput(value);
          if (error) setError("");
        }}
        keyboardType="decimal-pad"
        editable={!saving}
      />

      <View className="mt-3.5 flex-row items-center justify-between gap-3">
        <TouchableOpacity
          activeOpacity={0.7}
          disabled={saving || currentScaleFactor === DEFAULT_SCALE_FACTOR}
          onPress={() => confirmAndSave(DEFAULT_SCALE_FACTOR)}
          className={
            saving || currentScaleFactor === DEFAULT_SCALE_FACTOR
              ? "opacity-40"
              : undefined
          }
        >
          <Text className="text-sm font-medium text-textSecondary dark:text-textSecondary-dark">
            Restablecer ({DEFAULT_SCALE_FACTOR.toFixed(1)})
          </Text>
        </TouchableOpacity>

        <Button
          title="Guardar"
          size="sm"
          loading={saving}
          disabled={!hasChanged}
          onPress={() => confirmAndSave(roundedValue)}
        />
      </View>
    </View>
  );
}

export default function CalibrateSensorsScreen() {
  const theme = useTheme();
  const { devices, latestReadings, applyDeviceConfig, refreshDevices } =
    useSocket();
  const [refreshing, setRefreshing] = useState(false);

  const blowers = useMemo(() => {
    const seen = new Set<string>();
    return (Array.isArray(devices) ? devices : [])
      .filter((d) => d.isActive && d.blowerConfig)
      .filter((d) => {
        if (seen.has(d.blowerConfig.blowerId)) return false;
        seen.add(d.blowerConfig.blowerId);
        return true;
      })
      .map((d) => ({
        blowerId: d.blowerConfig.blowerId,
        name: d.blowerConfig.name ?? d.blowerConfig.blowerId,
        scaleFactor: d.blowerConfig.scaleFactor ?? DEFAULT_SCALE_FACTOR,
        livePsi: latestReadings.get(d.blowerConfig.blowerId)?.psi ?? null,
      }));
  }, [devices, latestReadings]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshDevices();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <ScreenLayout
      title="Calibración"
      showBackButton
      isScrollable
      refreshing={refreshing}
      onRefresh={handleRefresh}
    >
      <View className="mb-4 flex-row items-start gap-2.5 border-l-2 border-warning py-1 pl-3">
        <MaterialCommunityIcons
          name="alert-outline"
          size={17}
          color={theme.warning}
          style={{ marginTop: 1 }}
        />
        <Text className="flex-1 text-xs leading-5 text-textSecondary dark:text-textSecondary-dark">
          Ajuste técnico: modificar el factor de escala altera directamente las
          lecturas de presión (PSI). Úsalo únicamente con un manómetro de
          referencia.
        </Text>
      </View>

      {blowers.length === 0 ? (
        <EmptyState
          icon="tune"
          title="No hay sensores activos"
          description="Registra un soplador para poder calibrar su factor de escala."
        />
      ) : (
        blowers.map((b, index) => (
          <CalibrationRow
            key={b.blowerId}
            blowerId={b.blowerId}
            name={b.name}
            currentScaleFactor={b.scaleFactor}
            livePsi={b.livePsi}
            isFirst={index === 0}
            onSaved={(id, scaleFactor) => applyDeviceConfig(id, { scaleFactor })}
          />
        ))
      )}
    </ScreenLayout>
  );
}

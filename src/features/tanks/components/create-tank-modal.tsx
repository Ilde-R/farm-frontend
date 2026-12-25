import Button from "@/core/components/ui/button";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { TANK_STATUS_LABELS } from "@/features/tanks/constants/tank.constants";
import { useCreateTank, useTanks } from "@/features/tanks/hooks/use-tanks";
import { TankStatus } from "@/features/tanks/types/tank";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useMemo, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";

type CreateTankModalProps = {
  visible: boolean;
  onClose: () => void;
};

const STATUS_OPTIONS: {
  value: TankStatus;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  hint: string;
}[] = [
  {
    value: TankStatus.EMPTY,
    icon: "water-outline",
    hint: "Listo para sembrar",
  },
  {
    value: TankStatus.ACTIVE,
    icon: "waves",
    hint: "En operación",
  },
  {
    value: TankStatus.MAINTENANCE,
    icon: "wrench-outline",
    hint: "En revisión",
  },
];

export default function CreateTankModal({ visible, onClose }: CreateTankModalProps) {
  const theme = useTheme();
  const toast = useToast();
  const { tanks } = useTanks();
  const { mutateAsync: createTank } = useCreateTank();

  const suggestedTankNumber = useMemo(() => {
    if (tanks.length === 0) return 1;
    const maxNum = tanks.reduce((max, t) => Math.max(max, t.tankNumber), 0);
    return maxNum + 1;
  }, [tanks]);

  const [prevVisible, setPrevVisible] = useState(visible);
  const [tankNumber, setTankNumber] = useState("");
  const [tankStatus, setTankStatus] = useState<TankStatus>(TankStatus.EMPTY);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (visible) {
      setTankNumber(String(suggestedTankNumber));
      setTankStatus(TankStatus.EMPTY);
      setErrors({});
    }
  }

  function clearError(field: string) {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleCreate() {
    const newErrors: Record<string, string> = {};
    const number = Number(tankNumber.trim());

    if (!tankNumber.trim()) {
      newErrors.tankNumber = "El número de tanque es requerido";
    } else if (!Number.isInteger(number) || number < 1) {
      newErrors.tankNumber = "Ingresa un número entero mayor a 0";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      await createTank({
        tankNumber: number,
        tankStatus,
      });

      onClose();
      toast.show({
        message: `Tanque ${String(number).padStart(2, "0")} registrado correctamente.`,
        type: "success",
      });
    } catch (error) {
      if (
        error instanceof Error &&
        /el tanque número \d+ ya está registrado\.?/i.test(error.message)
      ) {
        setErrors({ tankNumber: error.message });
      } else {
        toast.show({
          message: getErrorMessage(error, "No se pudo registrar el tanque"),
          type: "error",
        });
      }
    } finally {
      setLoading(false);
    }
  }

  function getStatusAccent(statusValue: TankStatus) {
    if (statusValue === TankStatus.ACTIVE) return theme.success;
    if (statusValue === TankStatus.MAINTENANCE) return theme.warning;
    return theme.primary;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={loading ? undefined : onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <View className="flex-1 justify-end bg-black/50">
          <Pressable
            className="absolute inset-0"
            onPress={loading ? undefined : onClose}
          />

          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View className="rounded-t-3xl bg-backgroundElement px-6 pb-8 pt-3 dark:bg-backgroundElement-dark">
              <View className="mb-4 items-center">
                <View className="h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
              </View>

              <View className="mb-5 flex-row items-center justify-between">
                <View>
                  <Text className="text-xl font-bold text-text dark:text-text-dark">
                    Registrar tanque
                  </Text>
                  <Text className="mt-0.5 text-xs text-textSecondary dark:text-textSecondary-dark">
                    Siguiente número sugerido: #{suggestedTankNumber}
                  </Text>
                </View>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar"
                  onPress={onClose}
                  hitSlop={8}
                  disabled={loading}
                  className="h-9 w-9 items-center justify-center rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark"
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={20}
                    color={theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <TextField
                label="Número de tanque"
                containerClassName="mb-4"
                placeholder={`Ej: ${suggestedTankNumber}`}
                value={tankNumber}
                error={errors.tankNumber}
                onChangeText={(text) => {
                  setTankNumber(text.replace(/[^0-9]/g, ""));
                  clearError("tankNumber");
                }}
                keyboardType="number-pad"
                editable={!loading}
              />

              <Text className="mb-2 text-sm font-medium text-text dark:text-text-dark">
                Estado inicial
              </Text>
              <View className="mb-6 flex-row gap-2">
                {STATUS_OPTIONS.map((opt) => {
                  const isSelected = tankStatus === opt.value;
                  const accent = getStatusAccent(opt.value);
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      activeOpacity={0.75}
                      disabled={loading}
                      onPress={() => setTankStatus(opt.value)}
                      style={{
                        borderColor: isSelected ? accent : theme.border,
                        backgroundColor: isSelected ? accent + "14" : undefined,
                      }}
                      className="flex-1 items-center rounded-xl border bg-background px-2 py-3 dark:bg-background-dark"
                    >
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={20}
                        color={isSelected ? accent : theme.textSecondary}
                      />
                      <Text
                        style={{ color: isSelected ? accent : theme.text }}
                        className="mt-1.5 text-xs font-bold"
                        numberOfLines={1}
                      >
                        {TANK_STATUS_LABELS[opt.value]}
                      </Text>
                      <Text
                        className="mt-0.5 text-center text-[10px] text-textTertiary dark:text-textTertiary-dark"
                        numberOfLines={1}
                      >
                        {opt.hint}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View className="flex-row gap-3">
                <Button
                  title="Cancelar"
                  variant="secondary"
                  onPress={onClose}
                  disabled={loading}
                  className="flex-1"
                />

                <Button
                  title="Registrar"
                  onPress={handleCreate}
                  loading={loading}
                  className="flex-1"
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

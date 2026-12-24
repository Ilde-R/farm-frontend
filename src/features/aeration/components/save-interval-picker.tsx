import TextField from "@/core/components/ui/text-field";
import ThresholdSlider from "@/core/components/ui/threshold-slider";
import {
  DEFAULT_SCALE_FACTOR,
  SAVE_INTERVAL_MAX_SECONDS,
  SAVE_INTERVAL_MIN_SECONDS,
  SCALE_FACTOR_MAX,
  SCALE_FACTOR_MIN,
  THRESHOLD_MAX_PSI,
  THRESHOLD_MIN_PSI,
} from "@/features/aeration/constants/aeration.constants";
import { useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";

const SAVE_INTERVAL_OPTIONS = [
  { value: 1800, label: "30 min" },
  { value: 3600, label: "1 hora" },
  { value: 7200, label: "2 horas" },
  { value: 10800, label: "3 horas" },
];

interface SaveIntervalPickerProps {
  name: string;
  threshold: number;
  scaleFactor?: number | null;
  visible: boolean;
  currentValue: number;
  onSelect: (value: number) => void;
  onSetThreshold?: (threshold: number) => void;
  onSetScaleFactor?: (scaleFactor: number) => void;
  onClose: () => void;
}

export default function SaveIntervalPicker({
  name,
  threshold,
  scaleFactor,
  visible,
  currentValue,
  onSelect,
  onSetThreshold,
  onSetScaleFactor,
  onClose,
}: SaveIntervalPickerProps) {
  const [prevVisible, setPrevVisible] = useState(visible);
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [customError, setCustomError] = useState("");
  const [editingThreshold, setEditingThreshold] = useState(() =>
    Math.min(Math.max(threshold, THRESHOLD_MIN_PSI), THRESHOLD_MAX_PSI),
  );
  const [scaleInput, setScaleInput] = useState(
    String(scaleFactor ?? DEFAULT_SCALE_FACTOR),
  );
  const [scaleError, setScaleError] = useState("");

  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (visible) {
      setEditingThreshold(
        Math.min(Math.max(threshold, THRESHOLD_MIN_PSI), THRESHOLD_MAX_PSI),
      );
      setScaleInput(String(scaleFactor ?? DEFAULT_SCALE_FACTOR));
      setScaleError("");
    }
  }

  function handleSelect(value: number) {
    onSelect(value);
    onClose();
  }

  const isCustomValue = !SAVE_INTERVAL_OPTIONS.some(
    (option) => option.value === currentValue,
  );

  function handleCustomSave() {
    const seconds = Number(customInput);
    if (
      !Number.isInteger(seconds) ||
      seconds < SAVE_INTERVAL_MIN_SECONDS ||
      seconds > SAVE_INTERVAL_MAX_SECONDS
    ) {
      setCustomError(
        `El intervalo debe estar entre ${SAVE_INTERVAL_MIN_SECONDS} segundos y 3 horas.`,
      );
      return;
    }
    setCustomError("");
    onSelect(seconds);
    setCustomMode(false);
    onClose();
  }

  function handleScaleFactorSave() {
    const parsed = Number(scaleInput.replace(",", "."));
    if (
      !Number.isFinite(parsed) ||
      parsed < SCALE_FACTOR_MIN ||
      parsed > SCALE_FACTOR_MAX
    ) {
      setScaleError(
        `El factor de escala debe estar entre ${SCALE_FACTOR_MIN} y ${SCALE_FACTOR_MAX}.`,
      );
      return;
    }
    setScaleError("");
    onSetScaleFactor?.(Math.round(parsed * 100) / 100);
    onClose();
  }

  function handleClose() {
    setCustomMode(false);
    setCustomInput("");
    setCustomError("");
    setScaleError("");
    onClose();
  }

  function handleThresholdComplete(value: number) {
    onSetThreshold?.(value);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <View className="flex-1 justify-end bg-black/50">
          {/* Fondo clickeable para cerrar */}
          <Pressable className="absolute inset-0" onPress={handleClose} />

          {/* Contenido del modal (sin Pressable envolviendo) */}
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View className="max-h-[90%] overflow-hidden rounded-t-3xl bg-backgroundElement px-6 pb-8 pt-6 dark:bg-backgroundElement-dark">
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View className="mb-5 items-center">
                  <Text className="text-lg font-bold text-text dark:text-text-dark">
                    {name}
                  </Text>
                </View>

                <Text className="mb-3 text-center text-sm text-textSecondary dark:text-textSecondary-dark">
                  Intervalo de guardado (60 s – 3 h)
                </Text>

                {customMode ? (
                  <View>
                    <TextField
                      containerClassName="mb-4"
                      placeholder="Segundos (60-10800)"
                      value={customInput}
                      error={customError || undefined}
                      onChangeText={(value) => {
                        setCustomInput(value);
                        if (customError) setCustomError("");
                      }}
                      keyboardType="numeric"
                      autoFocus
                    />
                    <View className="flex-row justify-end gap-3">
                      <TouchableOpacity onPress={() => setCustomMode(false)}>
                        <Text className="text-base text-textSecondary dark:text-textSecondary-dark">
                          Volver
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={handleCustomSave}>
                        <Text className="text-base font-semibold text-primary dark:text-primary-dark">
                          Guardar
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View className="mb-5 flex-row flex-wrap justify-center gap-2.5">
                    {SAVE_INTERVAL_OPTIONS.map((opt) => {
                      const isSelected = currentValue === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          className={`rounded-lg px-5 py-3 ${
                            isSelected
                              ? "bg-backgroundSelected dark:bg-backgroundSelected-dark"
                              : "border border-transparent bg-background dark:bg-background-dark"
                          }`}
                          onPress={() => handleSelect(opt.value)}
                        >
                          <Text
                            className={`text-base ${
                              isSelected
                                ? "text-text dark:text-text-dark"
                                : "text-textSecondary dark:text-textSecondary-dark"
                            }`}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity
                      className={`rounded-lg border px-5 py-3 ${
                        isCustomValue
                          ? "border-transparent bg-backgroundSelected dark:bg-backgroundSelected-dark"
                          : "border-transparent bg-background dark:bg-background-dark"
                      }`}
                      onPress={() => {
                        setCustomInput(isCustomValue ? String(currentValue) : "");
                        setCustomMode(true);
                      }}
                    >
                      <Text
                        className={`text-base ${
                          isCustomValue
                            ? "font-bold text-text dark:text-text-dark"
                            : "text-textSecondary dark:text-textSecondary-dark"
                        }`}
                      >
                        Personalizado
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <View className="my-4 border-t border-border dark:border-border-dark" />

                <View>
                  <Text className="mb-1 text-center text-sm text-textSecondary dark:text-textSecondary-dark">
                    Umbral de alarma
                  </Text>
                  <Text className="mb-3 text-center text-2xl font-bold text-text dark:text-text-dark">
                    {editingThreshold.toFixed(1)} PSI
                  </Text>
                  <View className="mb-2 px-2">
                    <ThresholdSlider
                      value={editingThreshold}
                      min={THRESHOLD_MIN_PSI}
                      max={THRESHOLD_MAX_PSI}
                      onChange={setEditingThreshold}
                      onComplete={handleThresholdComplete}
                    />
                  </View>
                  <View className="mb-4 flex-row justify-between px-2">
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      {THRESHOLD_MIN_PSI.toFixed(1)} PSI
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      {THRESHOLD_MAX_PSI.toFixed(1)} PSI
                    </Text>
                  </View>
                </View>

                {onSetScaleFactor && (
                  <>
                    <View className="my-4 border-t border-border dark:border-border-dark" />

                    <View className="pb-2">
                      <Text className="mb-3 text-center text-sm text-textSecondary dark:text-textSecondary-dark">
                        Factor de escala ({SCALE_FACTOR_MIN} – {SCALE_FACTOR_MAX})
                      </Text>
                      <View className="flex-row items-start gap-2.5">
                        <TextField
                          containerClassName="flex-1"
                          placeholder="1.0"
                          value={scaleInput}
                          error={scaleError || undefined}
                          onChangeText={(value) => {
                            setScaleInput(value);
                            if (scaleError) setScaleError("");
                          }}
                          keyboardType="decimal-pad"
                        />
                        <TouchableOpacity
                          className="h-12 items-center justify-center rounded-xl bg-primary px-4"
                          activeOpacity={0.8}
                          onPress={handleScaleFactorSave}
                        >
                          <Text className="text-sm font-semibold text-white">
                            Aplicar
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </>
                )}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
import KeyboardModalSheet from "@/core/components/ui/keyboard-modal-sheet";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import ThresholdSlider from "@/core/components/ui/threshold-slider";
import {
  SAVE_INTERVAL_MAX_SECONDS,
  SAVE_INTERVAL_MIN_SECONDS,
  THRESHOLD_MAX_PSI,
  THRESHOLD_MIN_PSI,
} from "@/features/aeration/constants/aeration.constants";
import { useState } from "react";
import {
  Keyboard,
  ScrollView,
  TouchableOpacity,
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
  visible: boolean;
  currentValue: number;
  onSelect: (value: number) => void;
  onRename?: (name: string) => void;
  onSetThreshold?: (threshold: number) => void;
  onClose: () => void;
}

const MAX_BLOWER_NAME_LENGTH = 100;

export default function SaveIntervalPicker({
  name,
  threshold,
  visible,
  currentValue,
  onSelect,
  onRename,
  onSetThreshold,
  onClose,
}: SaveIntervalPickerProps) {
  const [prevVisible, setPrevVisible] = useState(visible);
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [customError, setCustomError] = useState("");
  const [editingName, setEditingName] = useState(name);
  const [nameError, setNameError] = useState("");
  const [editingThreshold, setEditingThreshold] = useState(() =>
    Math.min(Math.max(threshold, THRESHOLD_MIN_PSI), THRESHOLD_MAX_PSI),
  );

  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (visible) {
      setEditingName(name);
      setNameError("");
      setEditingThreshold(
        Math.min(Math.max(threshold, THRESHOLD_MIN_PSI), THRESHOLD_MAX_PSI),
      );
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

  function handleClose() {
    setCustomMode(false);
    setCustomInput("");
    setCustomError("");
    setNameError("");
    onClose();
  }

  function handleSaveName() {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setNameError("El nombre no puede estar vacío.");
      return;
    }
    if (trimmed.length > MAX_BLOWER_NAME_LENGTH) {
      setNameError(`Máximo ${MAX_BLOWER_NAME_LENGTH} caracteres.`);
      return;
    }
    setNameError("");
    if (trimmed !== name.trim()) {
      onRename?.(trimmed);
    }
    Keyboard.dismiss();
    onClose();
  }

  const hasNameChanged = editingName.trim() !== name.trim();

  function handleThresholdComplete(value: number) {
    onSetThreshold?.(value);
    onClose();
  }

  return (
    <KeyboardModalSheet
      visible={visible}
      onRequestClose={handleClose}
      contentClassName="px-6"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
                <View className="mb-5 items-center">
                  <View className="mb-3 h-1 w-10 rounded-full bg-border dark:bg-border-dark" />
                  <Text className="text-lg font-bold text-text dark:text-text-dark">
                    {name}
                  </Text>
                </View>

                {onRename && (
                  <>
                    <TextField
                      label="Nombre del soplador"
                      placeholder="Ej. Soplador principal"
                      value={editingName}
                      error={nameError || undefined}
                      maxLength={MAX_BLOWER_NAME_LENGTH}
                      onChangeText={(value) => {
                        setEditingName(value);
                        if (nameError) setNameError("");
                      }}
                      returnKeyType="done"
                      onSubmitEditing={handleSaveName}
                      rightAdornment={
                        hasNameChanged ? (
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Guardar nuevo nombre"
                            activeOpacity={0.75}
                            onPress={handleSaveName}
                            className="mr-2 rounded-lg bg-primary/12 px-3 py-1.5 dark:bg-primary-dark/15"
                          >
                            <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                              Guardar
                            </Text>
                          </TouchableOpacity>
                        ) : undefined
                      }
                    />
                    <View className="my-5 border-t border-border dark:border-border-dark" />
                  </>
                )}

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
      </ScrollView>
    </KeyboardModalSheet>
  );
}
import ScreenLayout from "@/core/components/layout/ScreenLayout";
import QrScanner from "@/core/components/qr-scanner";
import Button from "@/core/components/ui/button";
import TextField from "@/core/components/ui/text-field";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import {
  configureEsp32Service,
  createAerationDeviceService,
} from "@/features/aeration/services/aeration.service";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { subscriptionKeys } from "@/features/subscriptions/hooks/use-subscription";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type FlowStep =
  | "form"
  | "provisioning"
  | "instructions"
  | "sending"
  | "done"
  | "error";

function generateBlowerId(name: string, existingIds: Set<string>): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const slug = base || "soplador";
  if (!existingIds.has(slug)) return slug;

  let suffix = 2;
  while (existingIds.has(`${slug}-${suffix}`)) {
    suffix += 1;
  }
  return `${slug}-${suffix}`;
}

export default function AddAerationScreen() {
  const theme = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { devices, refreshDevices } = useSocket();

  const existingBlowerIds = useMemo(
    () =>
      new Set(
        devices
          .map((d) => d.blowerConfig?.blowerId?.toLowerCase())
          .filter((id): id is string => Boolean(id)),
      ),
    [devices],
  );

  const [step, setStep] = useState<FlowStep>("form");
  const [blowerName, setBlowerName] = useState("");
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [deviceKey, setDeviceKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [retryFrom, setRetryFrom] = useState<"provisioning" | "sending">(
    "provisioning",
  );

  function clearFieldError(field: string) {
    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  async function handleProvision() {
    const trimmedName = blowerName.trim();
    const nextErrors: Record<string, string> = {};

    if (!trimmedName) {
      nextErrors.blowerName = "Escribe un nombre para identificar el soplador";
    }
    if (!ssid.trim()) {
      nextErrors.ssid = "Escribe el nombre de la red Wi-Fi";
    }
    if (!password.trim()) {
      nextErrors.password = "Escribe la contraseña del Wi-Fi";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const generatedId = generateBlowerId(trimmedName, existingBlowerIds);

    setStep("provisioning");
    try {
      const response = await createAerationDeviceService({
        blowerId: generatedId,
        blowerName: trimmedName,
      });
      setDeviceKey(response.deviceKey);
      void refreshDevices();
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      setStep("instructions");
    } catch (e) {
      setRetryFrom("provisioning");
      setErrorMsg(
        getErrorMessage(e, "No se pudo registrar el soplador. Intenta de nuevo."),
      );
      setStep("error");
    }
  }

  async function handleSendConfig() {
    setStep("sending");
    try {
      await configureEsp32Service({
        ssid: ssid.trim(),
        pass: password.trim(),
        deviceKey,
      });
      void refreshDevices();
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      setStep("done");
    } catch (e) {
      setRetryFrom("sending");
      setErrorMsg(
        getErrorMessage(
          e,
          "No se pudo conectar con el sensor. Verifica que tu celular esté conectado a la red «Blower_Setup» e intenta de nuevo.",
        ),
      );
      setStep("error");
    }
  }

  function handleQrScanned(scannedSsid: string, scannedPassword: string) {
    setSsid(scannedSsid);
    setPassword(scannedPassword);
    if (scannedSsid.trim()) clearFieldError("ssid");
    if (scannedPassword.trim()) clearFieldError("password");
  }

  function handleFinish() {
    setStep("form");
    setBlowerName("");
    setSsid("");
    setPassword("");
    setDeviceKey("");
    setErrorMsg("");
    setFieldErrors({});
    router.replace("/(app)/(tabs)/sensors");
  }

  function handleRetry() {
    if (retryFrom === "provisioning") {
      void handleProvision();
    } else {
      void handleSendConfig();
    }
  }

  function renderContent() {
    switch (step) {
      case "form":
        return (
          <View className="pt-1">
            <Text className="mb-5 text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
              Paso 1 de 2 · Nombra tu soplador e ingresa el Wi-Fi de la granja
            </Text>

            <TextField
              label="Nombre del soplador"
              containerClassName="mb-5"
              placeholder="Ej: Soplador principal"
              value={blowerName}
              error={fieldErrors.blowerName}
              onChangeText={(value) => {
                setBlowerName(value);
                clearFieldError("blowerName");
              }}
              autoCapitalize="sentences"
            />

            <View className="mb-1.5 flex-row items-center justify-between">
              <Text className="text-sm font-medium text-text dark:text-text-dark">
                Red Wi-Fi de la granja
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Escanear código QR de la red Wi-Fi"
                activeOpacity={0.7}
                onPress={() => setShowScanner(true)}
                className="flex-row items-center gap-1"
              >
                <MaterialCommunityIcons
                  name="qrcode-scan"
                  size={14}
                  color={theme.primary}
                />
                <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                  Escanear QR
                </Text>
              </TouchableOpacity>
            </View>

            <TextField
              containerClassName="mb-4"
              placeholder="Nombre de la red Wi-Fi"
              value={ssid}
              error={fieldErrors.ssid}
              onChangeText={(value) => {
                setSsid(value);
                clearFieldError("ssid");
              }}
              autoCapitalize="none"
            />

            <TextField
              label="Contraseña del Wi-Fi"
              containerClassName="mb-6"
              placeholder="Contraseña de la red"
              value={password}
              error={fieldErrors.password}
              onChangeText={(value) => {
                setPassword(value);
                clearFieldError("password");
              }}
              secureTextEntry
              autoCapitalize="none"
            />

            <Button title="Continuar" onPress={handleProvision} />
          </View>
        );

      case "provisioning":
        return (
          <View className="items-center justify-center px-4 py-16">
            <ActivityIndicator size="small" color={theme.primary} />
            <Text className="mt-3 text-center text-sm text-textSecondary dark:text-textSecondary-dark">
              Registrando soplador...
            </Text>
          </View>
        );

      case "instructions":
        return (
          <View className="pt-1">
            <Text className="mb-5 text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
              Paso 2 de 2 · Conecta tu celular al sensor para pasarle el Wi-Fi
            </Text>

            <View className="border-t border-border/60 dark:border-border-dark/60">
              <View className="flex-row items-start gap-3 border-b border-border/60 py-4 dark:border-border-dark/60">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-primary/15 dark:bg-primary-dark/20">
                  <Text className="text-xs font-bold text-primary dark:text-primary-dark">
                    1
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-text dark:text-text-dark">
                    Abre el Wi-Fi de tu celular
                  </Text>
                  <Text className="mt-1 text-xs leading-5 text-textSecondary dark:text-textSecondary-dark">
                    Conéctate a la red temporal del sensor:
                  </Text>
                  <View className="mt-2.5 flex-row gap-6">
                    <View>
                      <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
                        Red
                      </Text>
                      <Text className="mt-0.5 text-sm font-bold text-text dark:text-text-dark">
                        Blower_Setup
                      </Text>
                    </View>
                    <View>
                      <Text className="text-[10px] font-medium uppercase tracking-wider text-textTertiary dark:text-textTertiary-dark">
                        Contraseña
                      </Text>
                      <Text className="mt-0.5 text-sm font-bold tabular-nums text-text dark:text-text-dark">
                        12345678
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View className="flex-row items-start gap-3 py-4">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-primary/15 dark:bg-primary-dark/20">
                  <Text className="text-xs font-bold text-primary dark:text-primary-dark">
                    2
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-text dark:text-text-dark">
                    Regresa aquí y presiona el botón
                  </Text>
                  <Text className="mt-1 text-xs leading-5 text-textSecondary dark:text-textSecondary-dark">
                    Si tu teléfono pregunta si deseas mantener la conexión sin
                    internet, elige «Mantener».
                  </Text>
                </View>
              </View>
            </View>

            <Button
              title="Conectar sensor"
              onPress={handleSendConfig}
              className="mt-4"
            />
          </View>
        );

      case "sending":
        return (
          <View className="items-center justify-center px-4 py-16">
            <ActivityIndicator size="small" color={theme.primary} />
            <Text className="mt-3 text-center text-sm text-textSecondary dark:text-textSecondary-dark">
              Enviando Wi-Fi al sensor...
            </Text>
          </View>
        );

      case "done":
        return (
          <View className="items-center px-2 pt-10">
            <MaterialCommunityIcons
              name="check-circle"
              size={52}
              color={theme.success}
            />
            <Text className="mt-4 text-center text-lg font-bold text-text dark:text-text-dark">
              ¡Soplador listo!
            </Text>
            <Text className="mt-2 text-center text-sm leading-5 text-textSecondary dark:text-textSecondary-dark">
              Vuelve a conectar tu celular a tu Wi-Fi normal. En unos segundos
              empezarás a ver la presión de «{blowerName.trim()}» en vivo.
            </Text>
            <Button
              title="Ver sensores"
              onPress={handleFinish}
              className="mt-8 w-full"
            />
          </View>
        );

      case "error":
        return (
          <View className="items-center px-2 pt-10">
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={52}
              color={theme.danger}
            />
            <Text className="mt-4 text-center text-base font-bold text-text dark:text-text-dark">
              No se pudo completar
            </Text>
            <Text className="mt-2 text-center text-sm leading-5 text-textSecondary dark:text-textSecondary-dark">
              {errorMsg}
            </Text>
            <Button
              title="Reintentar"
              onPress={handleRetry}
              className="mt-6 w-full"
            />
            {retryFrom === "provisioning" && (
              <Button
                title="Editar datos"
                variant="secondary"
                onPress={() => setStep("form")}
                className="mt-2.5 w-full"
              />
            )}
            <Button
              title="Cancelar"
              variant="ghost"
              onPress={() => router.back()}
              className="mt-2 w-full"
            />
          </View>
        );
    }
  }

  return (
    <>
      <ScreenLayout
        title="Agregar soplador"
        isScrollable={true}
        showBackButton={true}
      >
        {renderContent()}
      </ScreenLayout>

      <QrScanner
        visible={showScanner}
        onScanned={handleQrScanned}
        onClose={() => setShowScanner(false)}
      />
    </>
  );
}
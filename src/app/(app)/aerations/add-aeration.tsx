import ScreenLayout from "@/core/components/layout/ScreenLayout";
import QrScanner from "@/core/components/qr-scanner";
import Button from "@/core/components/ui/button";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import {
  configureEsp32Service,
  createAerationDeviceService,
} from "@/features/aeration/services/aeration.service";
import {
  isWifiScannerAvailable,
  scanWifiNetworks,
  type ScannedWifiNetwork,
  type WifiScanErrorCode,
} from "@/features/aeration/services/wifi-scanner.service";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { subscriptionKeys } from "@/features/subscriptions/hooks/use-subscription";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type WifiSignalIcon =
  | "wifi-strength-4"
  | "wifi-strength-3"
  | "wifi-strength-2"
  | "wifi-strength-1";

function getSignalIcon(rssi: number): WifiSignalIcon {
  if (rssi >= -60) return "wifi-strength-4";
  if (rssi >= -70) return "wifi-strength-3";
  if (rssi >= -80) return "wifi-strength-2";
  return "wifi-strength-1";
}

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

  const canScanWifi = isWifiScannerAvailable();
  const [wifiNetworks, setWifiNetworks] = useState<ScannedWifiNetwork[]>([]);
  const [scanningWifi, setScanningWifi] = useState(canScanWifi);
  const [hasScannedWifi, setHasScannedWifi] = useState(false);
  const [wifiScanError, setWifiScanError] = useState<string | null>(null);
  const [wifiScanErrorCode, setWifiScanErrorCode] =
    useState<WifiScanErrorCode | null>(null);
  const [manualWifiInput, setManualWifiInput] = useState(!canScanWifi);
  const [pickingNetwork, setPickingNetwork] = useState(true);
  const [showAllNetworks, setShowAllNetworks] = useState(false);
  const passwordInputRef = useRef<TextInput>(null);

  const handleScanWifi = useCallback(async (requestPermission = true) => {
    setScanningWifi(true);
    setWifiScanError(null);
    setWifiScanErrorCode(null);

    const result = await scanWifiNetworks({ requestPermission });
    setHasScannedWifi(true);
    setScanningWifi(false);

    if (result.errorMessage) {
      setWifiScanError(result.errorMessage);
      setWifiScanErrorCode(result.errorCode ?? "SCAN_FAILED");
      return;
    }

    setWifiNetworks(result.networks);
    if (result.networks.length > 0) {
      setManualWifiInput(false);
    }
  }, []);

  // Al abrir la pantalla en Android, busca automáticamente las redes Wi-Fi disponibles.
  useEffect(() => {
    if (!canScanWifi) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return handleScanWifi(true);
      }
    });
    return () => {
      active = false;
    };
  }, [canScanWifi, handleScanWifi]);

  const selectedNetwork = useMemo(
    () => wifiNetworks.find((net) => net.ssid === ssid.trim()) ?? null,
    [wifiNetworks, ssid],
  );
  const visibleNetworks = showAllNetworks
    ? wifiNetworks
    : wifiNetworks.slice(0, 5);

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
      nextErrors.ssid = canScanWifi
        ? "Selecciona una red Wi-Fi"
        : "Escribe el nombre de la red Wi-Fi";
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

  function handleSelectWifi(network: ScannedWifiNetwork) {
    setSsid(network.ssid);
    clearFieldError("ssid");
    setManualWifiInput(false);
    setPickingNetwork(false);
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 80);
  }

  function handleQrScanned(scannedSsid: string, scannedPassword: string) {
    setSsid(scannedSsid);
    setPassword(scannedPassword);
    if (scannedSsid.trim()) {
      clearFieldError("ssid");
      setManualWifiInput(false);
      setPickingNetwork(false);
    }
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
    setPickingNetwork(true);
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

            <View className="mb-2 flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <Text className="text-sm font-medium text-text dark:text-text-dark">
                {canScanWifi && !manualWifiInput
                  ? ssid.trim() && !pickingNetwork
                    ? "Red Wi-Fi seleccionada"
                    : "Redes Wi-Fi disponibles"
                  : "Red Wi-Fi de la granja"}
              </Text>
              <View className="flex-row items-center gap-3">
                {canScanWifi && (!ssid.trim() || pickingNetwork) && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Actualizar redes Wi-Fi cercanas"
                    activeOpacity={0.7}
                    disabled={scanningWifi}
                    onPress={() => void handleScanWifi(true)}
                    className="flex-row items-center gap-1"
                  >
                    <MaterialCommunityIcons
                      name="refresh"
                      size={14}
                      color={theme.primary}
                    />
                    <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                      Actualizar
                    </Text>
                  </TouchableOpacity>
                )}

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
            </View>

            {canScanWifi && !manualWifiInput && (
              <View className="mb-4">
                {ssid.trim() && !pickingNetwork ? (
                  <View className="flex-row items-center justify-between rounded-xl border border-primary/40 bg-primary/8 px-3.5 py-3 dark:border-primary-dark/40 dark:bg-primary-dark/15">
                    <View className="min-w-0 flex-1 flex-row items-center gap-2.5 pr-2">
                      <MaterialCommunityIcons
                        name={
                          selectedNetwork
                            ? getSignalIcon(selectedNetwork.rssi)
                            : "wifi"
                        }
                        size={19}
                        color={theme.primary}
                      />
                      <View className="min-w-0 flex-1">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-text dark:text-text-dark"
                        >
                          {ssid.trim()}
                        </Text>
                        <Text className="mt-0.5 text-[11px] text-textSecondary dark:text-textSecondary-dark">
                          {selectedNetwork && !selectedNetwork.is24Ghz
                            ? "Solo 5 GHz · el sensor requiere 2.4 GHz"
                            : "Lista para ingresar contraseña"}
                        </Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      accessibilityRole="button"
                      activeOpacity={0.7}
                      onPress={() => {
                        setPickingNetwork(true);
                        if (wifiNetworks.length === 0) {
                          void handleScanWifi(true);
                        }
                      }}
                      hitSlop={8}
                    >
                      <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                        Cambiar
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : scanningWifi && wifiNetworks.length === 0 ? (
                  <View className="flex-row items-center justify-center gap-2 rounded-xl border border-border bg-backgroundElement py-5 dark:border-border-dark dark:bg-backgroundElement-dark">
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      Buscando redes Wi-Fi cercanas...
                    </Text>
                  </View>
                ) : wifiNetworks.length > 0 ? (
                  <View className="overflow-hidden rounded-xl border border-border bg-backgroundElement dark:border-border-dark dark:bg-backgroundElement-dark">
                    {visibleNetworks.map((network, index) => {
                      const isSelected = ssid.trim() === network.ssid;
                      return (
                        <TouchableOpacity
                          key={network.ssid}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          activeOpacity={0.75}
                          onPress={() => handleSelectWifi(network)}
                          className={`flex-row items-center justify-between px-3.5 py-3 ${
                            index > 0
                              ? "border-t border-border/60 dark:border-border-dark/60"
                              : ""
                          } ${
                            isSelected
                              ? "bg-primary/10 dark:bg-primary-dark/15"
                              : ""
                          }`}
                        >
                          <View className="min-w-0 flex-1 flex-row items-center gap-2.5 pr-2">
                            <MaterialCommunityIcons
                              name={getSignalIcon(network.rssi)}
                              size={18}
                              color={
                                isSelected
                                  ? theme.primary
                                  : network.is24Ghz
                                    ? theme.textSecondary
                                    : theme.textTertiary
                              }
                            />
                            <View className="min-w-0 flex-1">
                              <Text
                                numberOfLines={1}
                                className={`text-sm ${
                                  isSelected
                                    ? "font-semibold text-primary dark:text-primary-dark"
                                    : "font-medium text-text dark:text-text-dark"
                                }`}
                              >
                                {network.ssid}
                              </Text>
                              {(network.isConnected || !network.is24Ghz) && (
                                <Text
                                  style={{
                                    color: !network.is24Ghz
                                      ? theme.warning
                                      : theme.textTertiary,
                                  }}
                                  className="mt-0.5 text-[11px]"
                                >
                                  {!network.is24Ghz
                                    ? "Solo 5 GHz · el sensor usa 2.4 GHz"
                                    : "Red actual del celular"}
                                </Text>
                              )}
                            </View>
                          </View>

                          <View className="flex-row items-center gap-2">
                            {network.isSecured && (
                              <MaterialCommunityIcons
                                name="lock-outline"
                                size={14}
                                color={theme.textTertiary}
                              />
                            )}
                            {isSelected && (
                              <MaterialCommunityIcons
                                name="check-circle"
                                size={18}
                                color={theme.primary}
                              />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}

                    {wifiNetworks.length > 5 && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.7}
                        onPress={() => setShowAllNetworks((prev) => !prev)}
                        className="border-t border-border/60 py-2.5 dark:border-border-dark/60"
                      >
                        <Text className="text-center text-xs font-semibold text-primary dark:text-primary-dark">
                          {showAllNetworks
                            ? "Ver menos redes"
                            : `Ver todas (${wifiNetworks.length})`}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : hasScannedWifi && !wifiScanError ? (
                  <View className="items-center rounded-xl border border-border bg-backgroundElement px-4 py-4 dark:border-border-dark dark:bg-backgroundElement-dark">
                    <Text className="text-center text-xs text-textSecondary dark:text-textSecondary-dark">
                      No se encontraron redes Wi-Fi cercanas.
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => void handleScanWifi(true)}
                      className="mt-2"
                    >
                      <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                        Buscar de nuevo
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {wifiScanError && (
                  <View className="mt-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5">
                    <Text className="text-xs leading-4 text-text dark:text-text-dark">
                      {wifiScanError}
                    </Text>
                    {(wifiScanErrorCode === "LOCATION_DISABLED" ||
                      wifiScanErrorCode === "PERMISSION_DENIED") && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => void Linking.openSettings()}
                        className="mt-1.5 self-start"
                      >
                        <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                          Abrir ajustes del celular
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {selectedNetwork && !selectedNetwork.is24Ghz && (
                  <Text className="mt-1.5 text-xs text-warning dark:text-warning-dark">
                    Aviso: el sensor ESP32 solo se conecta a redes Wi-Fi de 2.4 GHz.
                  </Text>
                )}

                {fieldErrors.ssid && (
                  <Text className="mt-1 text-xs text-textError dark:text-textError-dark">
                    {fieldErrors.ssid}
                  </Text>
                )}

                {(!ssid.trim() || pickingNetwork) && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.7}
                    onPress={() => setManualWifiInput(true)}
                    className="mt-2 self-start"
                  >
                    <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                      ¿No ves tu red? Escribir manualmente
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {(!canScanWifi || manualWifiInput) && (
              <View className="mb-4">
                <TextField
                  placeholder="Nombre de la red Wi-Fi (2.4 GHz)"
                  value={ssid}
                  error={fieldErrors.ssid}
                  onChangeText={(value) => {
                    setSsid(value);
                    clearFieldError("ssid");
                  }}
                  autoCapitalize="none"
                />
                {canScanWifi && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.7}
                    onPress={() => {
                      setManualWifiInput(false);
                      if (!hasScannedWifi || wifiNetworks.length === 0) {
                        void handleScanWifi(true);
                      }
                    }}
                    className="mt-2 self-start"
                  >
                    <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                      Elegir de redes disponibles
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <TextField
              ref={passwordInputRef}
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
import { requireOptionalNativeModule } from "expo-modules-core";
import { PermissionsAndroid, Platform } from "react-native";

export interface ScannedWifiNetwork {
  ssid: string;
  rssi: number;
  frequency: number;
  is24Ghz: boolean;
  isSecured: boolean;
  isConnected: boolean;
}

interface WifiScannerNativeModule {
  scanNetworksAsync: () => Promise<ScannedWifiNetwork[]>;
}

const nativeWifiScanner =
  Platform.OS === "android"
    ? requireOptionalNativeModule<WifiScannerNativeModule>("WifiScanner")
    : null;

export function isWifiScannerAvailable(): boolean {
  return Platform.OS === "android" && nativeWifiScanner !== null;
}

export type WifiScanErrorCode =
  | "UNAVAILABLE"
  | "PERMISSION_DENIED"
  | "WIFI_DISABLED"
  | "LOCATION_DISABLED"
  | "SCAN_FAILED";

export interface WifiScanResult {
  networks: ScannedWifiNetwork[];
  errorCode?: WifiScanErrorCode;
  errorMessage?: string;
}

export async function hasWifiScanPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  return PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
}

export async function requestWifiScanPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return false;

  const alreadyGranted = await hasWifiScanPermission();
  if (alreadyGranted) return true;

  const status = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: "Buscar redes Wi-Fi",
      message:
        "Android requiere permiso de ubicación para listar las redes Wi-Fi cercanas y configurar tu soplador.",
      buttonPositive: "Permitir",
      buttonNegative: "Cancelar",
    },
  );

  return status === PermissionsAndroid.RESULTS.GRANTED;
}

export async function scanWifiNetworks(options?: {
  requestPermission?: boolean;
}): Promise<WifiScanResult> {
  if (!nativeWifiScanner) {
    return {
      networks: [],
      errorCode: "UNAVAILABLE",
      errorMessage:
        "La búsqueda automática de redes estará disponible en la nueva compilación de Android.",
    };
  }

  const shouldRequest = options?.requestPermission ?? true;
  const granted = shouldRequest
    ? await requestWifiScanPermission()
    : await hasWifiScanPermission();

  if (!granted) {
    return {
      networks: [],
      errorCode: "PERMISSION_DENIED",
      errorMessage:
        "Activa el permiso de ubicación para ver las redes Wi-Fi disponibles, o escribe el nombre manualmente.",
    };
  }

  try {
    const networks = await nativeWifiScanner.scanNetworksAsync();
    return { networks: Array.isArray(networks) ? networks : [] };
  } catch (error) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "SCAN_FAILED";

    if (code === "WIFI_DISABLED") {
      return {
        networks: [],
        errorCode: "WIFI_DISABLED",
        errorMessage: "Activa el Wi-Fi de tu celular para buscar redes disponibles.",
      };
    }

    if (code === "LOCATION_DISABLED") {
      return {
        networks: [],
        errorCode: "LOCATION_DISABLED",
        errorMessage:
          "Activa la ubicación (GPS) en tu celular para que Android permita listar las redes Wi-Fi.",
      };
    }

    if (code === "PERMISSION_DENIED") {
      return {
        networks: [],
        errorCode: "PERMISSION_DENIED",
        errorMessage:
          "Se necesita permiso de ubicación para listar redes Wi-Fi cercanas.",
      };
    }

    return {
      networks: [],
      errorCode: "SCAN_FAILED",
      errorMessage:
        "No se pudieron obtener las redes Wi-Fi. Puedes escribirla manualmente o escanear el QR.",
    };
  }
}

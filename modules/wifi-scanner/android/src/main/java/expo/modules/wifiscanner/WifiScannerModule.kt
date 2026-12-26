package expo.modules.wifiscanner

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class WifiScannerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var activeReceiver: BroadcastReceiver? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("WifiScanner")

    AsyncFunction("scanNetworksAsync") { promise: Promise ->
      val appCtx = context.applicationContext
      val wifiManager = appCtx.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      if (wifiManager == null) {
        promise.reject("WIFI_UNAVAILABLE", "El servicio Wi-Fi no está disponible en este dispositivo.", null)
        return@AsyncFunction
      }

      val hasFineLocation = ContextCompat.checkSelfPermission(
        appCtx,
        Manifest.permission.ACCESS_FINE_LOCATION
      ) == PackageManager.PERMISSION_GRANTED

      if (!hasFineLocation) {
        promise.reject("PERMISSION_DENIED", "Se requiere permiso de ubicación para buscar redes Wi-Fi.", null)
        return@AsyncFunction
      }

      if (!wifiManager.isWifiEnabled) {
        promise.reject("WIFI_DISABLED", "Activa el Wi-Fi de tu celular para buscar redes disponibles.", null)
        return@AsyncFunction
      }

      if (!isLocationEnabled(appCtx)) {
        promise.reject("LOCATION_DISABLED", "Activa la ubicación (GPS) de tu celular para ver las redes Wi-Fi cercanas.", null)
        return@AsyncFunction
      }

      val settled = AtomicBoolean(false)
      lateinit var timeoutRunnable: Runnable

      val receiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
          if (settled.compareAndSet(false, true)) {
            mainHandler.removeCallbacks(timeoutRunnable)
            safeUnregister(appCtx, this)
            promise.resolve(collectNetworks(wifiManager))
          }
        }
      }

      timeoutRunnable = Runnable {
        if (settled.compareAndSet(false, true)) {
          safeUnregister(appCtx, receiver)
          promise.resolve(collectNetworks(wifiManager))
        }
      }

      // Cancelar cualquier receptor previo si hubiera quedado pendiente
      activeReceiver?.let { safeUnregister(appCtx, it) }
      activeReceiver = receiver

      try {
        ContextCompat.registerReceiver(
          appCtx,
          receiver,
          IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION),
          ContextCompat.RECEIVER_NOT_EXPORTED
        )

        @Suppress("DEPRECATION")
        val started = wifiManager.startScan()
        if (!started) {
          // Android limita escaneos frecuentes (4 cada 2 min); devolvemos los resultados más recientes en caché.
          if (settled.compareAndSet(false, true)) {
            safeUnregister(appCtx, receiver)
            promise.resolve(collectNetworks(wifiManager))
          }
          return@AsyncFunction
        }

        mainHandler.postDelayed(timeoutRunnable, 4000L)
      } catch (e: SecurityException) {
        if (settled.compareAndSet(false, true)) {
          safeUnregister(appCtx, receiver)
          promise.reject("PERMISSION_DENIED", "No se pudo acceder al escáner Wi-Fi por permisos del sistema.", e)
        }
      } catch (e: Exception) {
        if (settled.compareAndSet(false, true)) {
          safeUnregister(appCtx, receiver)
          promise.reject("SCAN_FAILED", "No se pudieron buscar las redes Wi-Fi.", e)
        }
      }
    }

    OnDestroy {
      val appCtx = appContext.reactContext?.applicationContext ?: return@OnDestroy
      activeReceiver?.let { safeUnregister(appCtx, it) }
      activeReceiver = null
      mainHandler.removeCallbacksAndMessages(null)
    }
  }

  private fun safeUnregister(appCtx: Context, receiver: BroadcastReceiver) {
    try {
      appCtx.unregisterReceiver(receiver)
    } catch (_: Exception) {
      // Ya estaba desregistrado
    }
    if (activeReceiver === receiver) {
      activeReceiver = null
    }
  }

  private fun isLocationEnabled(appCtx: Context): Boolean {
    val locationManager = appCtx.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
      ?: return true
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      locationManager.isLocationEnabled
    } else {
      @Suppress("DEPRECATION")
      locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
        locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    }
  }

  private fun getConnectedSsid(wifiManager: WifiManager): String? {
    return try {
      @Suppress("DEPRECATION")
      val raw = wifiManager.connectionInfo?.ssid ?: return null
      val cleaned = raw.trim().removeSurrounding("\"")
      if (cleaned.isEmpty() || cleaned.equals("<unknown ssid>", ignoreCase = true)) {
        null
      } else {
        cleaned
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun collectNetworks(wifiManager: WifiManager): List<Map<String, Any>> {
    val results: List<ScanResult> = try {
      wifiManager.scanResults ?: emptyList()
    } catch (_: SecurityException) {
      emptyList()
    }

    val connectedSsid = getConnectedSsid(wifiManager)
    val bySsid = LinkedHashMap<String, ScanResult>()

    for (result in results) {
      @Suppress("DEPRECATION")
      val ssid = (result.SSID ?: "").trim().removeSurrounding("\"")
      if (ssid.isEmpty() || ssid.equals("Blower_Setup", ignoreCase = true)) continue

      val existing = bySsid[ssid]
      if (existing == null) {
        bySsid[ssid] = result
      } else {
        val existing24 = existing.frequency in 2400..2500
        val current24 = result.frequency in 2400..2500
        // Priorizar banda 2.4 GHz (la que soporta ESP32-C3) y luego mejor señal RSSI
        if ((current24 && !existing24) || (current24 == existing24 && result.level > existing.level)) {
          bySsid[ssid] = result
        }
      }
    }

    return bySsid.entries
      .map { (ssid, result) ->
        val is24Ghz = result.frequency in 2400..2500
        val caps = result.capabilities ?: ""
        val isSecured = caps.contains("WPA", ignoreCase = true) ||
          caps.contains("WEP", ignoreCase = true) ||
          caps.contains("EAP", ignoreCase = true) ||
          caps.contains("SAE", ignoreCase = true)

        mapOf<String, Any>(
          "ssid" to ssid,
          "rssi" to result.level,
          "frequency" to result.frequency,
          "is24Ghz" to is24Ghz,
          "isSecured" to isSecured,
          "isConnected" to (connectedSsid != null && ssid == connectedSsid)
        )
      }
      .sortedWith(
        compareByDescending<Map<String, Any>> { it["isConnected"] as Boolean }
          .thenByDescending { it["is24Ghz"] as Boolean }
          .thenByDescending { it["rssi"] as Int }
      )
  }
}

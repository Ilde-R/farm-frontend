import { refreshAccessToken } from "@/core/api/axios.config";
import { API_URL } from "@/core/api/config";
import { logger } from "@/core/utils/logger";
import {
  WsEventType,
  type WsEventPayloadMap,
} from "@/features/aeration/types/aeration-socket";

type Listener<E extends WsEventType = WsEventType> = (
  data: WsEventPayloadMap[E],
) => void;

const WS_CLOSE_UNAUTHORIZED = 4001;
const VALID_EVENTS = new Set<string>(Object.values(WsEventType));

class AerationSocketService {
  private ws: WebSocket | null = null;
  private listeners = new Map<WsEventType, Set<Listener<any>>>();
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectDelay = 1000;
  private readonly MAX_DELAY = 30000;
  private token: string | null = null;
  private isRefreshingAuth = false;

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  get isConnecting(): boolean {
    return this.ws?.readyState === WebSocket.CONNECTING;
  }

  connect(token: string) {
    if ((this.isConnecting || this.isConnected) && this.token === token) {
      return;
    }

    this.clearReconnectTimer();
    this.cleanupCurrentConnection();

    this.token = token;
    this.ws = new WebSocket(this.buildWsUrl(token));

    this.ws.onopen = () => {
      this.reconnectDelay = 1000;
      this.clearReconnectTimer();
    };

    this.ws.onmessage = (event) => this.handleMessage(event.data);

    this.ws.onclose = (e) => {
      if (!this.token || e.code === 1000) return;

      if (e.code === WS_CLOSE_UNAUTHORIZED) {
        void this.handleUnauthorizedClose();
        return;
      }

      this.scheduleReconnect();
    };

    this.ws.onerror = (error) => {
      logger.warn("[WebSocket] Error de conexión:", error);
    };
  }

  reconnectIfDisconnected() {
    if (this.token && !this.isConnected && !this.isConnecting) {
      this.connect(this.token);
    }
  }

  disconnect() {
    this.clearReconnectTimer();
    this.token = null;
    this.isRefreshingAuth = false;
    this.cleanupCurrentConnection();
  }

  on<E extends WsEventType>(event: E, listener: Listener<E>) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  off<E extends WsEventType>(event: E, listener: Listener<E>) {
    this.listeners.get(event)?.delete(listener);
  }

  private emit<E extends WsEventType>(event: E, data: WsEventPayloadMap[E]) {
    this.listeners.get(event)?.forEach((listener) => listener(data));
  }

  private handleMessage(rawData: unknown) {
    if (typeof rawData !== "string") return;

    try {
      const parsed = JSON.parse(rawData);
      if (parsed && typeof parsed.event === "string" && VALID_EVENTS.has(parsed.event)) {
        const event = parsed.event as WsEventType;
        this.emit(event, parsed.data);
      }
    } catch (error) {
      logger.warn("[WebSocket] Error al parsear mensaje JSON:", error);
    }
  }

  private async handleUnauthorizedClose() {
    if (this.isRefreshingAuth || !this.token) return;
    this.isRefreshingAuth = true;

    try {
      const newToken = await refreshAccessToken();
      if (this.token) {
        this.reconnectDelay = 1000;
        this.connect(newToken);
      }
    } catch (error) {
      logger.warn("[WebSocket] No se pudo renovar el token tras cierre 4001:", error);
      this.disconnect();
    } finally {
      this.isRefreshingAuth = false;
    }
  }

  private buildWsUrl(token: string): string {
    const baseUrl = (API_URL || "")
      .trim()
      .replace(/\/+$/, "")
      .replace(/\/api\/v1$/, "")
      .replace(/\/+$/, "");
    return `${baseUrl.replace(/^http/, "ws")}/?token=${encodeURIComponent(token)}`;
  }

  private cleanupCurrentConnection() {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close(1000);
      this.ws = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || !this.token) return;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.token) this.connect(this.token);
    }, this.reconnectDelay);

    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.MAX_DELAY);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }
}

export const aerationSocketService = new AerationSocketService();
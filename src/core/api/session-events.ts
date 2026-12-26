export interface SubscriptionBlockedPayload {
  code?: string;
  message?: string;
}

type SessionExpiredListener = () => void;
type TokenRefreshedListener = (token: string) => void;
type SubscriptionBlockedListener = (payload: SubscriptionBlockedPayload) => void;

const expiredListeners = new Set<SessionExpiredListener>();
const refreshedListeners = new Set<TokenRefreshedListener>();
const subscriptionBlockedListeners = new Set<SubscriptionBlockedListener>();

/**
 * Suscribe un callback que se ejecuta cuando la sesión deja de ser válida
 * (por ejemplo, cuando el refresh del token falla en el interceptor de axios).
 * Devuelve una función para cancelar la suscripción.
 */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export function emitSessionExpired(): void {
  expiredListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Un listener no debe impedir que se notifique a los demás.
    }
  });
}

/**
 * Suscribe un callback que se ejecuta cuando el access token se renueva
 * automáticamente (por ejemplo, desde el interceptor de axios o al reconectar el WS).
 */
export function onTokenRefreshed(listener: TokenRefreshedListener): () => void {
  refreshedListeners.add(listener);
  return () => {
    refreshedListeners.delete(listener);
  };
}

export function emitTokenRefreshed(token: string): void {
  refreshedListeners.forEach((listener) => {
    try {
      listener(token);
    } catch {
      // Un listener no debe impedir que se notifique a los demás.
    }
  });
}

/**
 * Suscribe un callback que se ejecuta cuando el backend responde HTTP 402
 * (plan vencido, suspendido o cuenta sin suscripción activa).
 */
export function onSubscriptionBlocked(
  listener: SubscriptionBlockedListener,
): () => void {
  subscriptionBlockedListeners.add(listener);
  return () => {
    subscriptionBlockedListeners.delete(listener);
  };
}

export function emitSubscriptionBlocked(
  payload: SubscriptionBlockedPayload,
): void {
  subscriptionBlockedListeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // Un listener no debe impedir que se notifique a los demás.
    }
  });
}

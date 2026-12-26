import { setViewingSubscriptionScreen } from "@/core/api/axios.config";
import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import EmptyState from "@/core/components/ui/empty-state";
import Skeleton from "@/core/components/ui/skeleton";
import Text from "@/core/components/ui/text";
import { useToast } from "@/core/components/ui/toast";
import { useColorScheme, useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { batchKeys } from "@/features/batches/hooks/use-batches";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { useSubscriptionMe } from "@/features/subscriptions/hooks/use-subscription";
import type {
  SubscriptionBlockReason,
  SubscriptionStatus,
} from "@/features/subscriptions/types/subscription";
import { tankKeys } from "@/features/tanks/hooks/use-tanks";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";

const SUPPORT_WHATSAPP_E164 = "527714405760";
const SUPPORT_WHATSAPP_DISPLAY = "771 440 5760";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusMeta(
  status: SubscriptionStatus,
  inGracePeriod: boolean,
  isAllowed: boolean,
  theme: ReturnType<typeof useTheme>,
): { label: string; color: string } {
  if (!isAllowed) {
    if (status === "suspended") return { label: "Suspendido", color: theme.danger };
    if (status === "canceled") return { label: "Cancelado", color: theme.danger };
    return { label: "Vencido", color: theme.danger };
  }
  if (inGracePeriod || status === "past_due") {
    return { label: "Periodo de gracia", color: theme.warning };
  }
  if (status === "trialing") {
    return { label: "En prueba", color: theme.info };
  }
  if (status === "active") {
    return { label: "Activo", color: theme.success };
  }
  return { label: "Sin plan", color: theme.textTertiary };
}

function getBlockReasonMessage(reason: SubscriptionBlockReason | null): string | null {
  switch (reason) {
    case "SUBSCRIPTION_EXPIRED":
      return "Tu suscripción ha vencido. Renueva tu plan para volver a registrar datos y recibir alertas.";
    case "SUBSCRIPTION_SUSPENDED":
      return "Tu suscripción está suspendida temporalmente. Contacta a soporte para reactivarla.";
    case "SUBSCRIPTION_CANCELED":
      return "Tu suscripción fue cancelada. Activa un plan para continuar operando.";
    case "TENANT_INACTIVE":
      return "Tu granja está inactiva actualmente. Contacta a soporte para reactivar el acceso.";
    case "NO_SUBSCRIPTION":
      return "Tu cuenta aún no tiene un plan asignado.";
    default:
      return null;
  }
}

function UsageBarRow({
  label,
  used,
  limit,
  isFirst = false,
}: {
  label: string;
  used: number;
  limit: number;
  isFirst?: boolean;
}) {
  const theme = useTheme();
  const ratio = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const isNearLimit = limit > 0 && ratio >= 90;
  const barColor =
    limit > 0 && used >= limit
      ? theme.danger
      : isNearLimit
        ? theme.warning
        : theme.primary;

  return (
    <View
      className={`py-3.5 ${
        isFirst ? "" : "border-t border-border/50 dark:border-border-dark/50"
      }`}
    >
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-sm font-medium text-text dark:text-text-dark">
          {label}
        </Text>
        <Text className="text-sm font-semibold tabular-nums text-text dark:text-text-dark">
          {used}
          <Text className="text-xs font-normal text-textTertiary dark:text-textTertiary-dark">
            {" "}
            / {limit > 0 ? limit : "∞"}
          </Text>
        </Text>
      </View>

      <View className="h-1.5 w-full overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
        <View
          style={{
            width: `${ratio}%`,
            backgroundColor: barColor,
          }}
          className="h-full rounded-full"
        />
      </View>
    </View>
  );
}

function SubscriptionSkeleton() {
  return (
    <View className="gap-5 pt-2">
      <Skeleton className="h-40 w-full rounded-2xl" />
      <View className="gap-3 border-t border-border/60 pt-5 dark:border-border-dark/60">
        <Skeleton className="h-4 w-28 rounded-md" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </View>
    </View>
  );
}

export default function SubscriptionScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { refreshDevices } = useSocket();

  const { subscription, isLoading, error, fetchSubscription } =
    useSubscriptionMe();
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setViewingSubscriptionScreen(true);
    return () => {
      setViewingSubscriptionScreen(false);
    };
  }, []);

  const needsRenewal = Boolean(
    subscription &&
      (!subscription.isAllowed ||
        subscription.inGracePeriod ||
        subscription.daysRemaining <= 7),
  );

  async function handleOpenWhatsApp() {
    const planLabel = subscription?.plan?.name ?? "Sin plan activo";
    const accountLine = user?.email ? `\nCuenta: ${user.email}` : "";
    const intro = needsRenewal
      ? "Hola, quiero renovar mi suscripción de BioGestión."
      : "Hola, necesito información o soporte sobre mi plan de BioGestión.";
    const message = `${intro}${accountLine}\nPlan actual: ${planLabel}`;
    const url = `https://wa.me/${SUPPORT_WHATSAPP_E164}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
    } catch {
      toast.show({
        message: `No se pudo abrir WhatsApp. Escríbenos al ${SUPPORT_WHATSAPP_DISPLAY}.`,
        type: "error",
      });
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      const updated = await fetchSubscription();
      if (updated?.isAllowed) {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
          queryClient.invalidateQueries({ queryKey: tankKeys.list() }),
          queryClient.invalidateQueries({ queryKey: batchKeys.all }),
          refreshDevices(),
        ]);
      }
    } catch (err) {
      toast.show({
        message: getErrorMessage(
          err,
          "No se pudo actualizar tu suscripción.",
        ),
        type: "error",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  const statusMeta = subscription
    ? getStatusMeta(
        subscription.status,
        subscription.inGracePeriod,
        subscription.isAllowed,
        theme,
      )
    : null;
  const blockMessage = subscription
    ? getBlockReasonMessage(subscription.blockReason)
    : null;

  return (
    <ScreenLayout
      title="Mi plan"
      showBackButton
      isScrollable
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      {isLoading && !subscription ? (
        <SubscriptionSkeleton />
      ) : !subscription && error ? (
        <EmptyState
          icon="wifi-off"
          title="No se pudo cargar tu plan"
          description={error}
          actionLabel="Reintentar"
          onAction={() => {
            void fetchSubscription().catch(() => {});
          }}
        />
      ) : subscription ? (
        <View className="pb-6 pt-1">
          {/* ── Aviso de bloqueo o periodo de gracia ── */}
          {blockMessage && (
            <View
              style={{
                borderColor: `${theme.danger}40`,
                backgroundColor: `${theme.danger}10`,
              }}
              className="mb-4 flex-row items-start gap-2.5 rounded-xl border px-3.5 py-3"
            >
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={18}
                color={theme.danger}
              />
              <Text className="flex-1 text-xs leading-5 font-medium text-text dark:text-text-dark">
                {blockMessage}
              </Text>
            </View>
          )}

          {!blockMessage && subscription.inGracePeriod && (
            <View
              style={{
                borderColor: `${theme.warning}40`,
                backgroundColor: `${theme.warning}12`,
              }}
              className="mb-4 flex-row items-start gap-2.5 rounded-xl border px-3.5 py-3"
            >
              <MaterialCommunityIcons
                name="clock-alert-outline"
                size={18}
                color={theme.warning}
              />
              <Text className="flex-1 text-xs leading-5 font-medium text-text dark:text-text-dark">
                Estás en periodo de gracia ({subscription.gracePeriodDays}{" "}
                {subscription.gracePeriodDays === 1 ? "día" : "días"}). Renueva pronto para evitar interrupciones.
              </Text>
            </View>
          )}

          {/* ── Tarjeta principal del plan ── */}
          <View
            style={{
              borderColor: isDark ? theme.border : "rgba(15, 23, 42, 0.05)",
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: isDark ? 0 : 0.05,
              shadowRadius: 10,
              elevation: isDark ? 0 : 2,
            }}
            className="mb-6 rounded-2xl border bg-backgroundElement p-4 dark:bg-backgroundElement-dark"
          >
            <View className="flex-row items-start justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                  Plan actual
                </Text>
                <Text className="mt-1 text-2xl font-bold tracking-tight text-text dark:text-text-dark">
                  {subscription.plan?.name ?? "Sin plan activo"}
                </Text>
              </View>

              {statusMeta && (
                <View
                  style={{ backgroundColor: `${statusMeta.color}18` }}
                  className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1"
                >
                  <View
                    style={{ backgroundColor: statusMeta.color }}
                    className="h-1.5 w-1.5 rounded-full"
                  />
                  <Text
                    style={{ color: statusMeta.color }}
                    className="text-xs font-semibold"
                  >
                    {statusMeta.label}
                  </Text>
                </View>
              )}
            </View>

            {subscription.plan && (
              <Text className="mt-2 text-sm font-semibold tabular-nums text-textSecondary dark:text-textSecondary-dark">
                {subscription.plan.priceMonthlyMxn > 0
                  ? `$${subscription.plan.priceMonthlyMxn.toLocaleString("es-MX")} MXN / mes`
                  : "Plan sin costo"}
              </Text>
            )}

            <View className="mt-4 flex-row gap-4 border-t border-border/60 pt-3.5 dark:border-border-dark/60">
              <View className="flex-1">
                <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                  Vigencia
                </Text>
                <Text className="mt-0.5 text-sm font-semibold text-text dark:text-text-dark">
                  {formatShortDate(subscription.currentPeriodEnd)}
                </Text>
              </View>

              <View className="flex-1">
                <Text className="text-[11px] font-medium text-textSecondary dark:text-textSecondary-dark">
                  Tiempo restante
                </Text>
                <Text className="mt-0.5 text-sm font-semibold tabular-nums text-text dark:text-text-dark">
                  {subscription.daysRemaining > 0
                    ? `${subscription.daysRemaining} ${
                        subscription.daysRemaining === 1 ? "día" : "días"
                      }`
                    : "Vencido"}
                </Text>
              </View>
            </View>
          </View>

          {/* ── Uso actual de la cuenta ── */}
          <View className="mb-6 border-t border-border/60 pt-5 dark:border-border-dark/60">
            <Text className="mb-1 text-sm font-semibold text-text dark:text-text-dark">
              Uso de tu cuenta
            </Text>

            <UsageBarRow
              label="Tanques"
              used={subscription.usage.tanks.used}
              limit={subscription.usage.tanks.limit}
              isFirst
            />
            <UsageBarRow
              label="Sopladores"
              used={subscription.usage.blowers.used}
              limit={subscription.usage.blowers.limit}
            />
            <UsageBarRow
              label="Usuarios"
              used={subscription.usage.users.used}
              limit={subscription.usage.users.limit}
            />
          </View>

          {/* ── Beneficios del plan ── */}
          {subscription.plan && (
            <View className="mb-6 border-t border-border/60 pt-5 dark:border-border-dark/60">
              <Text className="mb-2 text-sm font-semibold text-text dark:text-text-dark">
                Incluido en tu plan
              </Text>

              {[
                {
                  label: "Historial de datos",
                  value: `${subscription.plan.historyDays} días`,
                  enabled: true,
                },
                {
                  label: "Notificaciones push",
                  value: subscription.plan.pushNotificationsEnabled
                    ? "Incluidas"
                    : "No incluidas",
                  enabled: subscription.plan.pushNotificationsEnabled,
                },
                {
                  label: "Alertas en tiempo real",
                  value: subscription.plan.realtimeAlertsEnabled
                    ? "Incluidas"
                    : "No incluidas",
                  enabled: subscription.plan.realtimeAlertsEnabled,
                },
              ].map((feature, index) => (
                <View
                  key={feature.label}
                  className={`flex-row items-center justify-between py-3.5 ${
                    index > 0
                      ? "border-t border-border/50 dark:border-border-dark/50"
                      : ""
                  }`}
                >
                  <View className="flex-row items-center gap-2.5">
                    <MaterialCommunityIcons
                      name={
                        feature.enabled
                          ? "check-circle-outline"
                          : "close-circle-outline"
                      }
                      size={18}
                      color={feature.enabled ? theme.success : theme.textTertiary}
                    />
                    <Text className="text-sm font-medium text-text dark:text-text-dark">
                      {feature.label}
                    </Text>
                  </View>

                  <Text className="text-xs font-medium text-textSecondary dark:text-textSecondary-dark">
                    {feature.value}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Renovación y soporte directo por WhatsApp ── */}
          <View className="border-t border-border/60 pt-5 dark:border-border-dark/60">
            <Button
              title={
                needsRenewal
                  ? "Renovar plan por WhatsApp"
                  : "Contactar soporte por WhatsApp"
              }
              variant={needsRenewal ? "primary" : "secondary"}
              onPress={handleOpenWhatsApp}
              icon={
                <MaterialCommunityIcons
                  name="whatsapp"
                  size={18}
                  color={needsRenewal ? theme.primaryForeground : theme.success}
                />
              }
            />
            <Text className="mt-2.5 text-center text-xs text-textTertiary dark:text-textTertiary-dark">
              Atención directa · {SUPPORT_WHATSAPP_DISPLAY}
            </Text>
          </View>
        </View>
      ) : null}
    </ScreenLayout>
  );
}

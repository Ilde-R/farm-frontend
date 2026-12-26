import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { validateEmail, validateUsername } from "@/core/utils/validations";
import { useSession } from "@/features/auth/contexts/AuthContext";
import { useSubscriptionMe } from "@/features/subscriptions/hooks/use-subscription";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, TouchableOpacity, View } from "react-native";

type ViewMode = "view" | "edit";

export default function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { user, signOut, updateUser, refreshUser, deleteAccount } = useSession();
  const { subscription, fetchSubscription } = useSubscriptionMe();

  const [mode, setMode] = useState<ViewMode>("view");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [loading, setLoading] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const syncedFarmNameRef = useRef(false);

  useEffect(() => {
    if (!user || user.farmName !== undefined || syncedFarmNameRef.current) {
      return;
    }
    syncedFarmNameRef.current = true;
    void refreshUser();
  }, [user, refreshUser]);

  function clearError(field: string) {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleEdit() {
    setUsername(user?.username ?? "");
    setEmail(user?.email ?? "");
    setErrors({});
    setMode("edit");
  }

  function handleCancel() {
    setErrors({});
    setMode("view");
  }

  function handleLogout() {
    Alert.alert("Cerrar sesión", "¿Estás seguro?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Salir", style: "destructive", onPress: () => signOut() },
    ]);
  }

  function handleDeleteAccount() {
    if (deletingAccount) return;

    Alert.alert(
      "Eliminar cuenta",
      "Esta acción eliminará permanentemente tu cuenta y los datos asociados. No se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar cuenta",
          style: "destructive",
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await deleteAccount();
            } catch (error) {
              toast.show({
                message: getErrorMessage(
                  error,
                  "No se pudo eliminar la cuenta.",
                ),
                type: "error",
              });
            } finally {
              setDeletingAccount(false);
            }
          },
        },
      ],
    );
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([
        refreshUser(),
        fetchSubscription().catch(() => {}),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleSave() {
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const newErrors: Record<string, string> = {};
    const usernameErr = validateUsername(trimmedUsername);
    const emailErr = validateEmail(trimmedEmail);

    if (usernameErr) newErrors.username = usernameErr;
    if (emailErr) newErrors.email = emailErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      await updateUser({ username: trimmedUsername, email: trimmedEmail });
      setUsername(trimmedUsername);
      setEmail(trimmedEmail);
      setMode("view");
      toast.show({ message: "Perfil actualizado.", type: "success" });
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudo actualizar el perfil."),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  const planSubtitle = subscription
    ? !subscription.isAllowed
      ? "Plan vencido o inactivo"
      : subscription.inGracePeriod
        ? `${subscription.plan?.name ?? "Plan"} · Periodo de gracia`
        : subscription.plan
          ? `${subscription.plan.name} · ${subscription.daysRemaining} ${
              subscription.daysRemaining === 1 ? "día restante" : "días restantes"
            }`
          : "Consulta tu plan actual"
    : "Consulta tu plan y límites";

  return (
    <ScreenLayout
      title="Perfil"
      isScrollable={true}
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
    >
      <View className="items-center pt-6">
        <View
          style={{ width: 80, height: 80, borderRadius: 40 }}
          className="mb-4 items-center justify-center bg-primary/10 dark:bg-primary-dark/15"
        >
          <MaterialCommunityIcons name="account" size={40} color={theme.primary} />
        </View>

        {mode === "view" ? (
          <>
            <Text className="mb-1 text-center text-xl font-bold text-text dark:text-text-dark">
              {user?.username}
            </Text>
            {user?.farmName &&
            user.farmName.trim().toLowerCase() !==
              (user.username ?? "").trim().toLowerCase() ? (
              <Text className="mb-0.5 text-center text-xs font-semibold text-primary dark:text-primary-dark">
                {user.farmName}
              </Text>
            ) : null}
            <Text className="text-sm text-textSecondary dark:text-textSecondary-dark">
              {user?.email}
            </Text>

            {/* Lista nativa full-width con divisores finos */}
            <View className="mt-7 w-full border-t border-border/60 dark:border-border-dark/60">
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Editar perfil"
                activeOpacity={0.7}
                onPress={handleEdit}
                className="flex-row items-center justify-between border-b border-border/60 py-4 dark:border-border-dark/60"
              >
                <View className="flex-row items-center gap-3.5">
                  <MaterialCommunityIcons
                    name="account-edit-outline"
                    size={21}
                    color={theme.primary}
                  />
                  <View>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      Editar perfil
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      Nombre de usuario y correo
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Mi plan y suscripción"
                activeOpacity={0.7}
                onPress={() => router.push("/(app)/subscription")}
                className="flex-row items-center justify-between border-b border-border/60 py-4 dark:border-border-dark/60"
              >
                <View className="flex-row items-center gap-3.5">
                  <MaterialCommunityIcons
                    name="crown-outline"
                    size={21}
                    color={
                      subscription && !subscription.isAllowed
                        ? theme.danger
                        : subscription?.inGracePeriod
                          ? theme.warning
                          : theme.primary
                    }
                  />
                  <View>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      Mi plan
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      {planSubtitle}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Calibración de sensores"
                activeOpacity={0.7}
                onPress={() => router.push("/aerations/calibrate")}
                className="flex-row items-center justify-between border-b border-border/60 py-4 dark:border-border-dark/60"
              >
                <View className="flex-row items-center gap-3.5">
                  <MaterialCommunityIcons
                    name="tune"
                    size={21}
                    color={theme.primary}
                  />
                  <View>
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      Calibración de sensores
                    </Text>
                    <Text className="text-xs text-textSecondary dark:text-textSecondary-dark">
                      Factor de escala de sopladores
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={theme.textTertiary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cerrar sesión"
                activeOpacity={0.7}
                onPress={handleLogout}
                className="flex-row items-center gap-3.5 border-b border-border/60 py-4 dark:border-border-dark/60"
              >
                <MaterialCommunityIcons
                  name="logout"
                  size={21}
                  color={theme.danger}
                />
                <Text className="text-sm font-semibold text-danger dark:text-danger-dark">
                  Cerrar sesión
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Eliminar cuenta"
                activeOpacity={0.7}
                disabled={deletingAccount}
                onPress={handleDeleteAccount}
                className="flex-row items-center gap-3.5 py-4"
              >
                <MaterialCommunityIcons
                  name="account-remove-outline"
                  size={21}
                  color={theme.textTertiary}
                />
                <Text className="text-sm font-medium text-textSecondary dark:text-textSecondary-dark">
                  {deletingAccount ? "Eliminando cuenta..." : "Eliminar cuenta"}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <Text className="mb-6 text-base text-textSecondary dark:text-textSecondary-dark">
              Editar tu información
            </Text>

            <View className="w-full">
              <TextField
                label="Usuario"
                containerClassName="mb-3"
                placeholder="Tu nombre de usuario"
                value={username}
                error={errors.username}
                onChangeText={(text) => {
                  setUsername(text);
                  clearError("username");
                }}
                autoCapitalize="none"
              />

              <TextField
                label="Email"
                containerClassName="mt-1"
                placeholder="Tu correo electrónico"
                value={email}
                error={errors.email}
                onChangeText={(text) => {
                  setEmail(text);
                  clearError("email");
                }}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View className="mt-6 flex-row gap-3">
              <Button
                title="Guardar"
                onPress={handleSave}
                loading={loading}
                className="flex-1"
              />
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={handleCancel}
                disabled={loading}
                className="flex-1"
              />
            </View>
          </>
        )}
      </View>
    </ScreenLayout>
  );
}

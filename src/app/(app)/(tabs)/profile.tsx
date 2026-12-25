import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { validateEmail, validateUsername } from "@/core/utils/validations";
import { useSession } from "@/features/auth/contexts/AuthContext";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Text, TouchableOpacity, View } from "react-native";

type ViewMode = "view" | "edit";

export default function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { user, signOut, updateUser } = useSession();

  const [mode, setMode] = useState<ViewMode>("view");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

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

  async function handleSave() {
    const newErrors: Record<string, string> = {};
    const usernameErr = validateUsername(username);
    const emailErr = validateEmail(email);

    if (usernameErr) newErrors.username = usernameErr;
    if (emailErr) newErrors.email = emailErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      await updateUser({ username, email });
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

  return (
    <ScreenLayout title="Perfil" isScrollable={true}>
      <View className="items-center pt-6">
        <View
          style={{ width: 80, height: 80, borderRadius: 40 }}
          className="mb-4 items-center justify-center bg-primary/10 dark:bg-primary-dark/15"
        >
          <MaterialCommunityIcons name="account" size={40} color={theme.primary} />
        </View>

        {mode === "view" ? (
          <>
            <Text className="mb-1 text-xl font-bold text-text dark:text-text-dark">
              {user?.username}
            </Text>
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
                className="flex-row items-center gap-3.5 py-4"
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

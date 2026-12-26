import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useKeyboardHeight } from "@/core/hooks/use-keyboard-height";
import { useTheme } from "@/core/theme/use-theme";
import { getErrorMessage } from "@/core/utils/errors";
import { validateEmail, validatePassword } from "@/core/utils/validations";
import { useSession } from "@/features/auth/contexts/AuthContext";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";

export default function LoginScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const theme = useTheme();
  const toast = useToast();
  const keyboardHeight = useKeyboardHeight();
  const { login } = useSession();
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function clearError(field: string) {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleLogin() {
    const trimmedEmail = email.trim();
    const newErrors: Record<string, string> = {};
    const emailErr = validateEmail(trimmedEmail);
    const passwordErr = validatePassword(password);

    if (emailErr) newErrors.email = emailErr;
    if (passwordErr) newErrors.password = passwordErr;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      await login({
        email: trimmedEmail,
        password,
      });
      router.replace("/");
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudo iniciar sesión."),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScreenLayout isScrollable={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingBottom: 32 + keyboardHeight,
        }}
      >
        <View className="px-1">
        <View className="items-center">
          <View className="mb-5 h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/30 dark:bg-primary-dark">
            <MaterialCommunityIcons name="leaf" size={32} color={theme.primaryForeground} />
          </View>
          <Text className="text-3xl font-bold tracking-tight text-text dark:text-text-dark">
            Inicia sesión
          </Text>
          <Text className="mt-1.5 text-center text-base text-textSecondary dark:text-textSecondary-dark">
            Bienvenido de nuevo a BioGestión
          </Text>
        </View>

        <View className="mt-10">
          <TextField
            containerClassName="mb-4"
            placeholder="Correo electrónico"
            value={email}
            error={errors.email}
            onChangeText={(text) => {
              setEmail(text);
              clearError("email");
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
          />

          <TextField
            containerClassName="mb-2"
            placeholder="Contraseña"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              clearError("password");
            }}
            secureTextEntry
            error={errors.password}
          />

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Recuperar contraseña"
            onPress={() =>
              router.push({
                pathname: "/(auth)/forgot-password",
                params: email.trim() ? { email: email.trim() } : undefined,
              })
            }
            hitSlop={8}
            className="mb-4 self-end py-1"
          >
            <Text className="text-sm font-medium text-primary dark:text-primary-dark">
              ¿Olvidaste tu contraseña?
            </Text>
          </TouchableOpacity>

          <Button
            title="Iniciar sesión"
            onPress={handleLogin}
            loading={loading}
            size="lg"
          />

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Crear una cuenta nueva"
            onPress={() => router.push("/(auth)/register")}
            className="mt-4"
          >
            <Text className="py-3 text-center text-base font-medium text-primary dark:text-primary-dark">
              Crear cuenta
            </Text>
          </TouchableOpacity>
        </View>
        </View>
      </ScrollView>
    </ScreenLayout>
  );
}
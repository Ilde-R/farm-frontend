import ScreenLayout from "@/core/components/layout/ScreenLayout";
import Button from "@/core/components/ui/button";
import Text from "@/core/components/ui/text";
import TextField from "@/core/components/ui/text-field";
import { useToast } from "@/core/components/ui/toast";
import { useKeyboardHeight } from "@/core/hooks/use-keyboard-height";
import { useTheme } from "@/core/theme/use-theme";
import { cn } from "@/core/utils/cn";
import { getErrorMessage } from "@/core/utils/errors";
import { validateEmail, validatePassword } from "@/core/utils/validations";
import {
  forgotPasswordService,
  resetPasswordService,
} from "@/features/auth/services/auth.service";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ScrollView,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type RecoveryStep = "email" | "reset";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const theme = useTheme();
  const toast = useToast();
  const keyboardHeight = useKeyboardHeight();

  const [step, setStep] = useState<RecoveryStep>("email");
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpFocused, setOtpFocused] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (resendCooldown <= 0) return;

    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [resendCooldown]);

  function clearError(field: string) {
    setErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleBack() {
    if (step === "reset") {
      setStep("email");
      setErrors({});
      return;
    }
    router.back();
  }

  async function handleRequestCode() {
    const normalizedEmail = email.trim();
    const emailErr = validateEmail(normalizedEmail);

    if (emailErr) {
      setErrors({ email: emailErr });
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      await forgotPasswordService({ email: normalizedEmail });
      setEmail(normalizedEmail);
      setCode("");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("reset");
      toast.show({
        message: "Si el correo está registrado, enviamos un código de 6 dígitos.",
        type: "success",
      });
    } catch (error) {
      toast.show({
        message: getErrorMessage(
          error,
          "No se pudo enviar el código de recuperación.",
        ),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleAlreadyHaveCode() {
    const normalizedEmail = email.trim();
    const emailErr = validateEmail(normalizedEmail);

    if (emailErr) {
      setErrors({ email: emailErr });
      return;
    }

    setEmail(normalizedEmail);
    setErrors({});
    setStep("reset");
  }

  async function handleResendCode() {
    if (resendCooldown > 0 || resending) return;

    const normalizedEmail = email.trim();
    setResending(true);

    try {
      await forgotPasswordService({ email: normalizedEmail });
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      toast.show({
        message: "Enviamos un nuevo código a tu correo.",
        type: "success",
      });
    } catch (error) {
      toast.show({
        message: getErrorMessage(error, "No se pudo reenviar el código."),
        type: "error",
      });
    } finally {
      setResending(false);
    }
  }

  async function handleResetPassword() {
    const newErrors: Record<string, string> = {};
    const normalizedEmail = email.trim();
    const emailErr = validateEmail(normalizedEmail);
    const passwordErr = validatePassword(newPassword);

    if (emailErr) newErrors.email = emailErr;
    if (code.length !== OTP_LENGTH) {
      newErrors.code = "Ingresa el código completo de 6 dígitos";
    }
    if (passwordErr) newErrors.newPassword = passwordErr;
    if (!confirmPassword) {
      newErrors.confirmPassword = "Confirma tu nueva contraseña";
    } else if (confirmPassword !== newPassword) {
      newErrors.confirmPassword = "Las contraseñas no coinciden";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setLoading(true);

    try {
      await resetPasswordService({
        email: normalizedEmail,
        code,
        newPassword,
      });

      toast.show({
        message: "Contraseña actualizada. Ya puedes iniciar sesión.",
        type: "success",
      });

      router.replace({
        pathname: "/(auth)/login",
        params: { email: normalizedEmail },
      });
    } catch (error) {
      toast.show({
        message: getErrorMessage(
          error,
          "No se pudo restablecer la contraseña. Revisa el código e inténtalo de nuevo.",
        ),
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  const activeBoxIndex = Math.min(code.length, OTP_LENGTH - 1);

  return (
    <ScreenLayout isScrollable={false}>
      <View className="flex-1">
        <View className="flex-row items-center pt-1">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Volver"
            activeOpacity={0.7}
            hitSlop={8}
            onPress={handleBack}
            className="-ml-2 h-10 w-10 items-center justify-center rounded-full active:bg-backgroundSelected dark:active:bg-backgroundSelected-dark"
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={24}
              color={theme.text}
            />
          </TouchableOpacity>
        </View>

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
                <MaterialCommunityIcons
                  name={step === "email" ? "lock-reset" : "shield-key-outline"}
                  size={32}
                  color={theme.primaryForeground}
                />
              </View>

              <Text className="text-center text-3xl font-bold tracking-tight text-text dark:text-text-dark">
                {step === "email" ? "Recuperar contraseña" : "Ingresa tu código"}
              </Text>

              {step === "email" ? (
                <Text className="mt-1.5 text-center text-base text-textSecondary dark:text-textSecondary-dark">
                  Te enviaremos un código de 6 dígitos a tu correo
                </Text>
              ) : (
                <View className="mt-1.5 items-center">
                  <Text className="text-center text-sm text-textSecondary dark:text-textSecondary-dark">
                    Enviamos un código de 6 dígitos a
                  </Text>
                  <View className="mt-1 flex-row items-center gap-2">
                    <Text className="text-sm font-semibold text-text dark:text-text-dark">
                      {email}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => {
                        setStep("email");
                        setErrors({});
                      }}
                      hitSlop={8}
                    >
                      <Text className="text-xs font-semibold text-primary dark:text-primary-dark">
                        Cambiar
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {step === "email" ? (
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
                  returnKeyType="send"
                  onSubmitEditing={handleRequestCode}
                />

                <Button
                  title="Enviar código"
                  onPress={handleRequestCode}
                  loading={loading}
                  size="lg"
                  className="mt-2"
                />

                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={handleAlreadyHaveCode}
                  className="mt-4"
                >
                  <Text className="py-3 text-center text-sm font-medium text-primary dark:text-primary-dark">
                    Ya tengo un código
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="mt-8">
                {/* ── Input OTP de 6 dígitos (soporta pegar y autocompletar) ── */}
                <View className="mb-5">
                  <Text className="mb-2 text-sm font-medium text-text dark:text-text-dark">
                    Código de verificación
                  </Text>

                  <View className="relative">
                    <View
                      pointerEvents="none"
                      className="flex-row justify-between gap-2"
                    >
                      {Array.from({ length: OTP_LENGTH }, (_, index) => {
                        const digit = code[index] ?? "";
                        const isActive = otpFocused && index === activeBoxIndex;
                        const hasError = Boolean(errors.code);

                        return (
                          <View
                            key={index}
                            className={cn(
                              "h-14 flex-1 items-center justify-center rounded-xl border bg-backgroundElement dark:bg-backgroundElement-dark",
                              isActive
                                ? "border-2 border-primary dark:border-primary-dark"
                                : hasError
                                  ? "border-textError dark:border-textError-dark"
                                  : digit
                                    ? "border-primary/50 dark:border-primary-dark/50"
                                    : "border-border dark:border-border-dark",
                            )}
                          >
                            <Text
                              maxFontSizeMultiplier={1.15}
                              className="text-xl font-bold tabular-nums text-text dark:text-text-dark"
                            >
                              {digit}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    <TextInput
                      accessibilityLabel="Código OTP de 6 dígitos"
                      value={code}
                      onChangeText={(text) => {
                        const digits = text.replace(/[^0-9]/g, "").slice(0, OTP_LENGTH);
                        setCode(digits);
                        clearError("code");
                      }}
                      onFocus={() => setOtpFocused(true)}
                      onBlur={() => setOtpFocused(false)}
                      keyboardType="number-pad"
                      maxLength={OTP_LENGTH}
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      caretHidden
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        bottom: 0,
                        left: 0,
                        opacity: 0.01,
                      }}
                    />
                  </View>

                  {errors.code ? (
                    <Text className="mt-1.5 text-xs text-textError dark:text-textError-dark">
                      {errors.code}
                    </Text>
                  ) : null}
                </View>

                <TextField
                  containerClassName="mb-1"
                  placeholder="Nueva contraseña"
                  value={newPassword}
                  onChangeText={(text) => {
                    setNewPassword(text);
                    clearError("newPassword");
                  }}
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  error={errors.newPassword}
                />
                <Text className="mb-4 text-xs text-textSecondary dark:text-textSecondary-dark">
                  Mín. 8 caracteres, mayúscula, minúscula, número y carácter especial
                </Text>

                <TextField
                  containerClassName="mb-5"
                  placeholder="Confirmar contraseña"
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    clearError("confirmPassword");
                  }}
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  error={errors.confirmPassword}
                  returnKeyType="done"
                  onSubmitEditing={handleResetPassword}
                />

                <Button
                  title="Restablecer contraseña"
                  onPress={handleResetPassword}
                  loading={loading}
                  size="lg"
                />

                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={resendCooldown > 0 || resending}
                  onPress={handleResendCode}
                  className="mt-4"
                >
                  <Text
                    className={cn(
                      "py-3 text-center text-sm font-medium",
                      resendCooldown > 0 || resending
                        ? "text-textTertiary dark:text-textTertiary-dark"
                        : "text-primary dark:text-primary-dark",
                    )}
                  >
                    {resending
                      ? "Reenviando código..."
                      : resendCooldown > 0
                        ? `Reenviar código en ${resendCooldown}s`
                        : "Reenviar código"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}

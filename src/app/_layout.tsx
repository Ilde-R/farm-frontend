import { queryClient } from "@/core/api/query-client";
import { onSubscriptionBlocked } from "@/core/api/session-events";
import { ErrorBoundary } from "@/core/components/error-boundary";
import { SplashScreenController } from "@/core/components/splash-screen-controller";
import { ToastProvider } from "@/core/components/ui/toast";
import { Colors } from "@/core/constants/theme";
import {
  setupNotifications,
  subscribeToPressureAlertResponses,
} from "@/core/utils/notifications";
import { SocketProvider } from "@/features/aeration/contexts/AerationSocketContext";
import { SessionProvider, useSession } from "@/features/auth/contexts/AuthContext";
import { dashboardKeys } from "@/features/dashboard/hooks/use-dashboard";
import { subscriptionKeys } from "@/features/subscriptions/hooks/use-subscription";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  Inter_900Black,
  useFonts,
} from "@expo-google-fonts/inter";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo } from "react";
import { useColorScheme } from "react-native";
import "../../global.css";

function RootNavigator() {
  const { token } = useSession();
  const scheme = useColorScheme();
  const palette = Colors[scheme === "dark" ? "dark" : "light"];

  const navigationTheme = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.background,
        card: palette.backgroundElement,
        text: palette.text,
        border: palette.border,
      },
    };
  }, [scheme, palette]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(palette.background).catch(() => {});
  }, [palette.background]);

  useEffect(() => {
    if (!token) return;
    return subscribeToPressureAlertResponses(() => {
      router.push("/(app)/(tabs)/sensors");
    });
  }, [token]);

  useEffect(() => {
    if (!token) return;
    return onSubscriptionBlocked(() => {
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.me() });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    });
  }, [token]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ animation: "fade" }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />

        <Stack.Protected guard={!token}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={!!token}>
          <Stack.Screen name="(app)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    // Preload the icon font so first paint never shows invisible icons.
    ...MaterialCommunityIcons.font,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
  });

  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    setupNotifications();
  }, []);

  if (!fontsReady) {
    return null;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <SocketProvider>
            <SplashScreenController fontsReady={fontsReady} />
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </SocketProvider>
        </SessionProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

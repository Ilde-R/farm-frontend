import Text from "@/core/components/ui/text";
import { useTheme } from "@/core/theme/use-theme";
import { DEFAULT_THRESHOLD_PSI } from "@/features/aeration/constants/aeration.constants";
import { useSocket } from "@/features/aeration/contexts/AerationSocketContext";
import CreateTankModal from "@/features/tanks/components/create-tank-modal";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Haptics from "expo-haptics";
import { usePathname, useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useMemo, useState } from "react";
import { Platform, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type TabIconName = keyof typeof MaterialCommunityIcons.glyphMap;

interface TabBarIconPillProps {
  name: TabIconName;
  color: string;
  focused: boolean;
  activeBg: string;
  badgeCount?: number;
  badgeColor?: string;
}

function TabBarIconPill({
  name,
  color,
  focused,
  activeBg,
  badgeCount = 0,
  badgeColor,
}: TabBarIconPillProps) {
  return (
    <View
      style={{
        width: 56,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? activeBg : "transparent",
      }}
    >
      <MaterialCommunityIcons name={name} size={22} color={color} />
      {badgeCount > 0 && (
        <View
          style={{
            position: "absolute",
            right: 8,
            top: 2,
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            paddingHorizontal: 4,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: badgeColor,
          }}
        >
          <Text
            allowFontScaling={false}
            className="text-[9px] font-bold leading-none text-white"
          >
            {badgeCount > 9 ? "9+" : badgeCount}
          </Text>
        </View>
      )}
    </View>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { devices, latestReadings, thresholds } = useSocket();
  const [showCreateTank, setShowCreateTank] = useState(false);

  const isTanksTab = pathname.includes("/tanks");
  const isSensorsTab = pathname.includes("/sensors");
  const showFab = isTanksTab || isSensorsTab;

  const activeAlertsCount = useMemo(() => {
    let count = 0;
    const seen = new Set<string>();
    for (const device of devices) {
      const blowerId = device.blowerConfig?.blowerId;
      if (!device.isActive || !blowerId || seen.has(blowerId)) continue;
      seen.add(blowerId);

      const reading = latestReadings.get(blowerId);
      if (!reading) continue;
      const threshold =
        thresholds.get(blowerId) ??
        device.blowerConfig.currentThreshold ??
        DEFAULT_THRESHOLD_PSI;
      if (reading.isAlert ?? reading.psi <= threshold) {
        count += 1;
      }
    }
    return count;
  }, [devices, latestReadings, thresholds]);

  // Deja el espacio real de los botones/gestos del sistema (insets.bottom) + 8px de aire extra
  // y crece suavemente si el usuario tiene letra grande (tope 1.15x para no invadir la pantalla).
  const cappedTabFontScale = Math.min(Math.max(fontScale, 1), 1.15);
  const tabBarBottomPadding = insets.bottom + 8;
  const tabBarHeight = Math.round(64 + (cappedTabFontScale - 1) * 18) + tabBarBottomPadding;
  const fabBottom = tabBarHeight + 16;
  const activePillBg = `${theme.primary}1F`;

  function handleTabPress() {
    if (Platform.OS !== "web") {
      Haptics.selectionAsync().catch(() => {});
    }
  }

  function handleFabPress() {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    if (isTanksTab) {
      setShowCreateTank(true);
      return;
    }
    if (isSensorsTab) {
      router.push("/aerations/add-aeration");
    }
  }

  return (
    <View className="flex-1 bg-background dark:bg-background-dark">
      <Tabs
        screenListeners={{
          tabPress: handleTabPress,
        }}
        screenOptions={{
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.textSecondary,
          tabBarAllowFontScaling: true,
          tabBarLabel: ({ color, children }) => (
            <Text
              maxFontSizeMultiplier={1.12}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                color,
                fontFamily: "Inter_600SemiBold",
                fontSize: 11,
                marginTop: 2,
              }}
            >
              {children}
            </Text>
          ),
          tabBarIconStyle: {
            width: 56,
            height: 30,
          },
          tabBarItemStyle: {
            paddingTop: 6,
          },
          tabBarStyle: {
            backgroundColor: theme.backgroundElement,
            borderTopWidth: 1,
            borderTopColor: theme.border,
            height: tabBarHeight,
            paddingBottom: tabBarBottomPadding,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 8,
          },
          headerShown: false,
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: "Inicio",
            tabBarIcon: ({ focused }) => (
              <TabBarIconPill
                name={focused ? "view-dashboard" : "view-dashboard-outline"}
                color={focused ? theme.primary : theme.textSecondary}
                focused={focused}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="sensors"
          options={{
            title: "Sensores",
            tabBarIcon: ({ focused }) => (
              <TabBarIconPill
                name="gauge"
                color={focused ? theme.primary : theme.textSecondary}
                focused={focused}
                activeBg={activePillBg}
                badgeCount={activeAlertsCount}
                badgeColor={theme.danger}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="tanks"
          options={{
            title: "Tanques",
            tabBarIcon: ({ focused }) => (
              <TabBarIconPill
                name="waves"
                color={focused ? theme.primary : theme.textSecondary}
                focused={focused}
                activeBg={activePillBg}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Perfil",
            tabBarIcon: ({ focused }) => (
              <TabBarIconPill
                name={focused ? "account" : "account-outline"}
                color={focused ? theme.primary : theme.textSecondary}
                focused={focused}
                activeBg={activePillBg}
              />
            ),
          }}
        />
      </Tabs>

      {showFab && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={isTanksTab ? "Registrar tanque" : "Agregar sensor"}
          activeOpacity={0.85}
          onPress={handleFabPress}
          className="absolute right-5 z-50 h-14 w-14 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-black/25 dark:bg-primary-dark"
          style={{ bottom: fabBottom }}
        >
          <MaterialCommunityIcons
            name="plus"
            size={28}
            color={theme.primaryForeground}
          />
        </TouchableOpacity>
      )}

      <CreateTankModal
        visible={showCreateTank}
        onClose={() => setShowCreateTank(false)}
      />
    </View>
  );
}

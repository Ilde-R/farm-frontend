import Text from "@/core/components/ui/text";
import { useKeyboardHeight } from "@/core/hooks/use-keyboard-height";
import { useTheme } from "@/core/theme/use-theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useRouter } from "expo-router";
import { ReactNode } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface ScreenLayoutProps {
  children: ReactNode;
  title?: string;
  headerRight?: ReactNode;
  isScrollable?: boolean;
  showBackButton?: boolean;
  style?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
}

export default function ScreenLayout({
  children,
  title,
  headerRight,
  isScrollable = true,
  showBackButton = false,
  style,
  refreshing = false,
  onRefresh,
}: ScreenLayoutProps) {
  const theme = useTheme();
  const router = useRouter();
  const keyboardHeight = useKeyboardHeight();

  const Header = title ? (
    <View className="mb-4 flex-row items-center justify-between gap-2">
      <View className="min-w-0 flex-1 flex-row items-center gap-1">
        {showBackButton && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Volver"
            activeOpacity={0.7}
            hitSlop={8}
            onPress={() => router.back()}
            className="-ml-2 h-10 w-10 shrink-0 items-center justify-center rounded-full active:bg-backgroundSelected dark:active:bg-backgroundSelected-dark"
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
          </TouchableOpacity>
        )}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          maxFontSizeMultiplier={1.18}
          className="min-w-0 flex-1 text-3xl font-bold tracking-tight text-text dark:text-text-dark"
        >
          {title}
        </Text>
      </View>

      {headerRight && (
        <View className="shrink-0 flex-row items-center gap-2">{headerRight}</View>
      )}
    </View>
  ) : null;

  const Content = isScrollable ? (
    <ScrollView
      style={style}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: 92 + keyboardHeight }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.textSecondary}
            colors={[theme.primary]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, style]}>
      {children}
    </View>
  );

  return (
    <SafeAreaView
      className="flex-1 bg-background dark:bg-background-dark"
      edges={["top"]}
    >
      <View className="mx-auto w-full max-w-3xl flex-1 px-4 pt-3">
        {Header}
        {Content}
      </View>
    </SafeAreaView>
  );
}

import { useTheme } from "@/core/theme/use-theme";
import { useCallback, useRef } from "react";
import { type GestureResponderEvent, View } from "react-native";

interface ThresholdSliderProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  onComplete?: (value: number) => void;
}

export default function ThresholdSlider({
  value,
  min = 0,
  max = 10,
  onChange,
  onComplete,
}: ThresholdSliderProps) {
  const theme = useTheme();
  const trackLayout = useRef({ x: 0, width: 0 });
  const trackRef = useRef<View>(null);
  const latestValue = useRef(value);

  const clampAndRound = useCallback(
    (pageX: number) => {
      const { x, width } = trackLayout.current;
      if (width <= 0) return latestValue.current;
      const ratio = Math.min(Math.max((pageX - x) / width, 0), 1);
      const raw = min + ratio * (max - min);
      const rounded = Math.round(raw * 10) / 10;
      return Math.min(Math.max(rounded, min), max);
    },
    [min, max],
  );

  const handleGrant = (e: GestureResponderEvent) => {
    const pageX = e.nativeEvent.pageX;
    trackRef.current?.measureInWindow((x, _y, width) => {
      trackLayout.current = { x, width };
      const v = clampAndRound(pageX);
      latestValue.current = v;
      onChange(v);
    });
  };

  const handleMove = (e: GestureResponderEvent) => {
    if (trackLayout.current.width <= 0) return;
    const v = clampAndRound(e.nativeEvent.pageX);
    latestValue.current = v;
    onChange(v);
  };

  const handleRelease = () => {
    onComplete?.(latestValue.current);
  };

  const pct = Math.min(
    Math.max(((value - min) / (max - min)) * 100, 0),
    100,
  );

  return (
    <View
      ref={trackRef}
      onLayout={() => {
        trackRef.current?.measureInWindow((x, _y, width) => {
          trackLayout.current = { x, width };
        });
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={handleGrant}
      onResponderMove={handleMove}
      onResponderRelease={handleRelease}
      onResponderTerminate={handleRelease}
      className="h-8 justify-center"
    >
      <View className="h-3 overflow-hidden rounded-full bg-backgroundSelected dark:bg-backgroundSelected-dark">
        <View
          style={{ width: `${pct}%` }}
          className="h-full rounded-full bg-primary dark:bg-primary-dark"
        />
      </View>
      <View
        style={{
          position: "absolute",
          left: `${pct}%`,
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: "white",
          marginLeft: -12,
          borderWidth: 1.5,
          borderColor: theme.border,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.3,
          shadowRadius: 3,
          elevation: 4,
        }}
      />
    </View>
  );
}

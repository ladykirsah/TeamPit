import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "./AppProviders";
import { glideTo } from "./motion";
import { APP_FONT_STYLE } from "@/ui/appFont";

interface SegmentedProps<T extends string> {
  /** What the choice is about, for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

const PAD = 2;

/**
 * The guide's segmented control: one row of choices, the chosen one lifted onto a white pill. The
 * pill glides to a new choice on 220 ms glide (motion reference); under reduced motion it is simply
 * there.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = options.findIndex((o) => o.value === value);
  const step = width > 0 ? (width - PAD * 2) / options.length : 0;
  // Until the track is measured, the chosen segment carries its own pill, as before.
  const gliding = step > 0 && index >= 0;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: theme.segBg }]}
    >
      {gliding && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { width: step, backgroundColor: theme.segOn },
            glideTo(index * step, reduced),
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[
              styles.segment,
              on && !gliding && [styles.lift, { backgroundColor: theme.segOn }],
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.text, { color: theme.text, fontWeight: on ? "600" : "500" }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", padding: PAD, borderRadius: 10 },
  segment: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  lift: { boxShadow: "0 2px 6px rgba(0,0,0,0.10)" },
  pill: {
    position: "absolute",
    top: PAD,
    left: PAD,
    height: 32,
    borderRadius: 8,
    boxShadow: "0 2px 6px rgba(0,0,0,0.10)",
  },
  text: { ...APP_FONT_STYLE, fontSize: 15, lineHeight: 20 },
});

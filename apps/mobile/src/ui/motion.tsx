import { forwardRef, useEffect, useState, type ComponentRef, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  type ModalProps,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  cubicBezier,
  linear,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  CURVE,
  DIALOG_FROM,
  RISE,
  SETTLE,
  SPRING,
  exitTiming,
  pressTiming,
  staggerDelay,
  timing,
  type CurveName,
  type Timing,
} from "@/lib/motion";

/** A token curve as a CSS-style timing function (Reanimated runs it as real CSS on the web). */
export function cssCurve(curve: CurveName) {
  if (curve === "linear") return "linear" as const;
  if (curve === "settle") return linear(...SETTLE);
  const [x1, y1, x2, y2] = CURVE[curve];
  return cubicBezier(x1, y1, x2, y2);
}

/** A token curve for withTiming (sheets and dialogs never use settle; glide stands in). */
function jsCurve(curve: CurveName) {
  if (curve === "linear") return Easing.linear;
  const [x1, y1, x2, y2] = CURVE[curve === "settle" ? "glide" : curve];
  return Easing.bezier(x1, y1, x2, y2);
}

function withToken(to: number, t: Timing) {
  return withTiming(to, { duration: t.duration, easing: jsCurve(t.curve) });
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressState = PressableStateCallbackType & { hovered: boolean };
export type PressScaleProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
};

/**
 * A Pressable that goes in to 97% in 90 ms and springs back in 290 ms (the reference's press).
 * Same props as Pressable; a style function also hears `hovered`. A disabled one stays still, and
 * under reduced motion it never scales (its colour still changes).
 */
export const PressScale = forwardRef<ComponentRef<typeof Pressable>, PressScaleProps>(
  function PressScale({ style, onPressIn, onPressOut, onHoverIn, onHoverOut, ...rest }, ref) {
    const reduced = useReducedMotion();
    const [pressed, setPressed] = useState(false);
    const [hovered, setHovered] = useState(false);
    const base = typeof style === "function" ? style({ pressed, hovered }) : style;
    const t = pressTiming(pressed && !rest.disabled, reduced);
    const colour = timing("micro", "enter", reduced);
    return (
      <AnimatedPressable
        ref={ref as never}
        {...rest}
        onPressIn={(e) => {
          setPressed(true);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          setPressed(false);
          onPressOut?.(e);
        }}
        onHoverIn={(e) => {
          setHovered(true);
          onHoverIn?.(e);
        }}
        onHoverOut={(e) => {
          setHovered(false);
          onHoverOut?.(e);
        }}
        style={[
          base,
          {
            transform: [{ scale: t.scale }],
            // Its colour still fades in 120 ms, as every other button's (public/index.html).
            transitionProperty: ["transform", "backgroundColor", "borderColor"],
            transitionDuration: [t.duration, colour.duration, colour.duration],
            transitionTimingFunction: [
              cssCurve(t.curve),
              cssCurve(colour.curve),
              cssCurve(colour.curve),
            ],
          },
        ]}
      />
    );
  },
);

/**
 * Moves an absolutely placed highlight (the segmented control's white pill) to a new spot on
 * 220 ms glide. Reduced motion: it is simply there.
 */
export function glideTo(x: number, reduced: boolean): ViewStyle {
  const t = timing("glide", "glide", reduced);
  return {
    transform: [{ translateX: x }],
    transitionProperty: reduced ? "none" : "transform",
    transitionDuration: t.duration,
    transitionTimingFunction: cssCurve(t.curve),
  } as ViewStyle;
}

/**
 * Keyframes for an entrance that leaves nothing behind when it ends (fill "backwards"), so a page
 * that holds bars fixed to the screen keeps them fixed.
 */
function entrance(
  fromY: number,
  t: Timing,
  delay: number,
  reduced: boolean,
): Record<string, unknown> {
  return {
    animationName: {
      from: reduced ? { opacity: 0 } : { opacity: 0, transform: [{ translateY: fromY }] },
      to: reduced ? { opacity: 1 } : { opacity: 1, transform: [{ translateY: 0 }] },
    },
    animationDuration: t.duration,
    animationDelay: reduced ? 0 : delay,
    animationTimingFunction: cssCurve(t.curve),
    animationFillMode: "backwards",
  };
}

/** A new page rises 8 px and fades in on 220 ms glide. Reduced motion: fades only, 120 ms. */
export function PageRise(props: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const t = timing("glide", "glide", reduced);
  return (
    <Animated.View style={[styles.fill, entrance(RISE.page, t, 0, reduced) as ViewStyle]}>
      {props.children}
    </Animated.View>
  );
}

/**
 * Style for a frame (a Home tile) that rises 12 px and fades in on 220 ms glide, 30 ms after the
 * one before (capped at 6). `play` false (a revisit) or reduced motion: nothing.
 */
export function riseStyle(index: number, play: boolean, reduced: boolean): ViewStyle {
  if (!play || reduced) return {};
  return entrance(
    RISE.frame,
    timing("glide", "glide", false),
    staggerDelay(index),
    false,
  ) as ViewStyle;
}

/**
 * A frame that rises 12 px and fades in on 220 ms glide, 30 ms after the one before (capped at 6).
 * `play` false (a revisit) or reduced motion: it is simply there.
 */
export function RiseIn(props: {
  index: number;
  play: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  if (!props.play || reduced)
    return <Animated.View style={props.style}>{props.children}</Animated.View>;
  const t = timing("glide", "glide", false);
  return (
    <Animated.View
      style={[props.style, entrance(RISE.frame, t, staggerDelay(props.index), false) as ViewStyle]}
    >
      {props.children}
    </Animated.View>
  );
}

/**
 * A toast drops 14 px and settles in 460 ms, no overshoot. Reduced motion: fades in, 120 ms.
 * Give it a `key` per message so each new message drops again.
 */
export function ToastDrop(props: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduced = useReducedMotion();
  const t = timing("drop", "settle", reduced);
  return (
    <Animated.View style={[props.style, entrance(RISE.toast, t, 0, reduced) as ViewStyle]}>
      {props.children}
    </Animated.View>
  );
}

/**
 * A pop-up menu's Modal: the whole layer fades in on 200 ms enter (the reference's menus).
 * Drop-in for `<Modal transparent animationType="fade">`.
 */
export function MenuModal({ children, ...props }: Omit<ModalProps, "animationType">) {
  const reduced = useReducedMotion();
  const t = timing("small", "enter", reduced);
  return (
    <Modal {...props} animationType="none">
      {props.visible === false ? null : (
        <Animated.View
          style={[
            styles.fill,
            {
              animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
              animationDuration: t.duration,
              animationTimingFunction: cssCurve(t.curve),
              animationFillMode: "backwards",
            } as ViewStyle,
          ]}
        >
          {children}
        </Animated.View>
      )}
    </Modal>
  );
}

/**
 * A sheet's or panel's motion. The scrim fades in on 220 ms glide; the sheet comes up from below
 * (phone) or in from the right (computer) on the app's sheet spring. `leave(then)` plays the way
 * out (200 ms exit) and then calls `then`. Reduced motion: the scrim fades, the sheet is in place.
 */
export function useSheetMotion(from: "bottom" | "right", distance: number) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);
  const scrim = useSharedValue(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    shown.value = reduced ? 1 : withSpring(1, SPRING.sheet);
    scrim.value = withToken(1, timing("glide", "glide", reduced));
  }, [reduced, shown, scrim]);
  const sheetStyle = useAnimatedStyle(() => {
    const off = (1 - shown.value) * distance;
    return { transform: [from === "bottom" ? { translateY: off } : { translateX: off }] };
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const leave = (then: () => void) => {
    if (leaving) return;
    if (reduced) return then();
    setLeaving(true);
    const t = exitTiming(false);
    shown.value = withToken(0, t);
    scrim.value = withToken(0, t);
    setTimeout(then, t.duration);
  };
  return { sheetStyle, scrimStyle, leave };
}

/**
 * A dialog's motion: scrim as a sheet's; the box grows from 96%, fades in and rises from 6% low on
 * the app's gentle spring. Reduced motion: the scrim fades, the box is in place.
 */
export function useDialogMotion() {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  const scrim = useSharedValue(0);
  const height = useSharedValue(0);
  useEffect(() => {
    if (!reduced) shown.value = withSpring(1, SPRING.gentle);
    scrim.value = withToken(1, timing("glide", "glide", reduced));
  }, [reduced, shown, scrim]);
  const boxStyle = useAnimatedStyle(() => {
    const p = shown.value;
    return {
      opacity: p,
      transform: [
        { translateY: (1 - p) * DIALOG_FROM.y * height.value },
        { scale: DIALOG_FROM.scale + (1 - DIALOG_FROM.scale) * p },
      ],
    };
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const onBoxLayout = (e: { nativeEvent: { layout: { height: number } } }) => {
    height.value = e.nativeEvent.layout.height;
  };
  return { boxStyle, scrimStyle, onBoxLayout };
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

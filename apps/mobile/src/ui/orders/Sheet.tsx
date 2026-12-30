import { useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SIDE_PANEL_WIDTH, sheetMaxHeight, sheetPlacement } from "@/lib/frame";
import { RaisedLayer, useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { PressScale, useSheetMotion } from "../motion";
import { PHONE_MAX_WIDTH, RADIUS, SPACE, TYPE } from "../theme";
import { ICON } from "./icons";

interface SheetProps {
  title: string;
  /**
   * A long title (a product's name): at most this many lines, then …, kept clear of the pills on
   * both sides (owner, 4 Nov: the ดูป้าย title ran under ปิด).
   */
  titleLines?: number;
  /** A second, grey line under the title — the order number. */
  sub?: string;
  /** A small tool right after the title — การเงิน's copy mark on a bill number. */
  titleTool?: ReactNode;
  /** Left pill; "ยกเลิก" (close) by default. */
  closeLabel?: string;
  /** A left pill that does something else than close — the filter's "ล้าง". `a11y` speaks a bare "‹". */
  left?: { label: string; onPress: () => void; a11y?: string };
  /** Closing by the backdrop, the system back, or the default left pill. */
  onClose: () => void;
  /** No left pill: a sheet whose one way on is its own button (รับเงินแล้ว → เสร็จ). */
  noPill?: boolean;
  /** A right pill that opens the next step — a details sheet's "แก้ไข" (ตั้งค่าอะไหล่). */
  right?: { label: string; onPress: () => void };
  /** The red ✓ on the right, for a sheet whose choices apply together (the filter). */
  onDone?: () => void;
  /** Tall sheets reach the top of the screen; short ones sit on the bottom. */
  tall?: boolean;
  children: ReactNode;
}

/**
 * The Orders pages' pop-up: rounded top, a pill to close on the left, the task named in the middle.
 * On a computer it opens as a panel on the right with the same header (computer guide, 4 Nov 2026).
 */
/** A popup: its colours are one step up from the page in dark mode (RaisedLayer). */
export function Sheet(props: SheetProps) {
  return (
    <RaisedLayer>
      <SheetBody {...props} />
    </RaisedLayer>
  );
}

function SheetBody(props: SheetProps) {
  const { theme } = useTheme();
  const screen = useWindowDimensions();
  const side = sheetPlacement(screen.width, PHONE_MAX_WIDTH) === "side";
  const { t } = useLang();
  const insets = useSafeAreaInsets();
  // Up from below on a phone, in from the right on a computer; its own ways out play the way out.
  const motion = useSheetMotion(side ? "right" : "bottom", side ? SIDE_PANEL_WIDTH : screen.height);
  const close = () => motion.leave(props.onClose);
  // The widest pill, measured, so a long title can keep clear of both sides and stay centred.
  const [pillWidth, setPillWidth] = useState(0);
  const long = props.titleLines !== undefined;
  const measure = long
    ? (e: { nativeEvent: { layout: { width: number } } }) => {
        const w = e.nativeEvent.layout.width;
        setPillWidth((now) => Math.max(now, w));
      }
    : undefined;
  return (
    <Modal visible transparent animationType="none" onRequestClose={close}>
      <View style={[styles.fill, side && styles.sideRow]}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, motion.scrimStyle]}
        />
        <Pressable
          style={props.tall && !side ? styles.topGap : styles.fill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t({ th: "ปิด", en: "Close" })}
        />
        <Animated.View
          style={[
            styles.sheet,
            { maxHeight: sheetMaxHeight(props.tall === true) },
            props.tall && styles.fill,
            side && [styles.side, { width: SIDE_PANEL_WIDTH }],
            { backgroundColor: theme.bg, paddingBottom: insets.bottom + SPACE.xl },
            motion.sheetStyle,
          ]}
          accessibilityViewIsModal
        >
          <View style={[styles.head, long && styles.longHead]}>
            {props.noPill ? (
              <View />
            ) : (
              <PressScale
                onPress={props.left?.onPress ?? close}
                onLayout={measure}
                accessibilityRole="button"
                accessibilityLabel={props.left?.a11y}
                style={[
                  styles.pill,
                  { backgroundColor: theme.surface, borderColor: theme.glassLine },
                ]}
              >
                <Text style={[styles.pillText, { color: theme.text }]}>
                  {props.left?.label ?? props.closeLabel ?? t({ th: "ยกเลิก", en: "Cancel" })}
                </Text>
              </PressScale>
            )}
            <View
              style={[
                styles.titles,
                long && [styles.longTitles, { paddingHorizontal: pillWidth + SPACE.s }],
              ]}
              pointerEvents={props.titleTool ? "box-none" : "none"}
            >
              <View style={styles.titleRow} pointerEvents="box-none">
                <Text
                  style={[styles.title, long && styles.longTitle, { color: theme.text }]}
                  accessibilityRole="header"
                  numberOfLines={props.titleLines}
                >
                  {props.title}
                </Text>
                {props.titleTool}
              </View>
              {props.sub ? (
                <Text style={[styles.sub, { color: theme.textMuted }]}>{props.sub}</Text>
              ) : null}
            </View>
            {props.right && !props.onDone && (
              <PressScale
                onPress={props.right.onPress}
                onLayout={measure}
                accessibilityRole="button"
                style={[
                  styles.pill,
                  { backgroundColor: theme.surface, borderColor: theme.glassLine },
                ]}
              >
                <Text style={[styles.pillText, { color: theme.text }]}>{props.right.label}</Text>
              </PressScale>
            )}
            {props.onDone && (
              <PressScale
                onPress={props.onDone}
                onLayout={measure}
                accessibilityRole="button"
                accessibilityLabel={t({ th: "ใช้ตัวกรอง", en: "Apply" })}
                style={[styles.done, { backgroundColor: theme.button }]}
              >
                <LineIcon d={ICON.check} color={theme.onPrimary} size={20} strokeWidth={2.8} />
              </PressScale>
            )}
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {props.children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  topGap: { height: 54 },
  sideRow: { flexDirection: "row" },
  /** The computer's right-hand panel: full height, square on the right edge. */
  side: {
    maxHeight: "100%",
    height: "100%",
    borderTopRightRadius: 0,
    borderTopLeftRadius: RADIUS.sheet,
    borderBottomLeftRadius: RADIUS.sheet,
    boxShadow: "-12px 0 40px rgba(0,0,0,0.14)",
  },
  sheet: {
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    paddingTop: 14,
    paddingHorizontal: SPACE.l,
  },
  head: { height: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  /** Room for a two-line title (2 × the headline's 24). */
  longHead: { height: 48 },
  pill: {
    height: 44,
    paddingHorizontal: SPACE.l,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: "center",
    zIndex: 1,
  },
  pillText: { ...TYPE.body },
  titles: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  title: { ...TYPE.headline },
  longTitles: { top: 0, bottom: 0, justifyContent: "center" },
  longTitle: { flexShrink: 1, textAlign: "center" },
  sub: { ...TYPE.footnote },
  done: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  body: { paddingTop: SPACE.l, gap: SPACE.m },
});

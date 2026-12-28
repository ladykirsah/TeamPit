import { StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { APP_FONT_STYLE } from "@/ui/appFont";
import { PressScale, riseStyle } from "@/ui/motion";
import { useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { Group } from "../orders/parts";
import { RADIUS, SPACE, TYPE } from "../theme";

/** A count that opens its list: one of หน้าหลัก's squares. */
export function Tile(props: {
  label: string;
  count: number | null;
  icon: string;
  colour: string;
  /** Inside a computer card: a soft grey tile, no line of its own (DeskHome board). */
  inCard?: boolean;
  /** One of three across. */
  third?: boolean;
  /** Its place in the row, for the rise-in wave, and whether the wave plays (first visit). */
  rise: number;
  play: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const enter = riseStyle(props.rise, props.play, reduced);
  const idle = props.count == null || props.count === 0;
  if (props.inCard)
    // Computer card: the GGC guide's small summary frame (white, hairline, icon + label over number).
    return (
      <PressScale
        onPress={props.onPress}
        accessibilityRole="button"
        accessibilityLabel={`${props.label} ${props.count ?? "—"}`}
        style={[
          styles.frame,
          props.third && styles.third,
          { backgroundColor: theme.surface, borderColor: theme.border },
          enter,
        ]}
      >
        <View style={[styles.frameDot, { backgroundColor: idle ? theme.textFaint : props.colour }]}>
          <LineIcon d={props.icon} color="#FFFFFF" size={14} strokeWidth={2.4} />
        </View>
        <View style={styles.frameText}>
          <Text style={[TYPE.subhead, { color: theme.textMuted }]} numberOfLines={1}>
            {props.label}
          </Text>
          <Text style={[styles.frameCount, { color: theme.text }]}>{props.count ?? "—"}</Text>
        </View>
      </PressScale>
    );
  return (
    <PressScale
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${props.label} ${props.count ?? "—"}`}
      style={[
        styles.tile,
        props.third && [styles.third, styles.thirdPhone],
        props.inCard
          ? [styles.tileInCard, { backgroundColor: theme.bg }]
          : {
              backgroundColor: theme.surface,
              borderWidth: theme.cardLine,
              borderColor: theme.border,
            },
        enter,
      ]}
    >
      <View style={styles.tileTop}>
        <View style={[styles.dot, { backgroundColor: idle ? theme.textFaint : props.colour }]}>
          <LineIcon d={props.icon} color="#FFFFFF" size={16} strokeWidth={2.4} />
        </View>
        <Text style={[styles.count, { color: idle ? theme.textFaint : theme.text }]}>
          {props.count ?? "—"}
        </Text>
      </View>
      <Text style={[TYPE.subhead, { color: theme.text }]} numberOfLines={1}>
        {props.label}
      </Text>
    </PressScale>
  );
}

export function Offline() {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <View style={styles.offline}>
      <Group>
        <View style={[styles.note, styles.top]} accessibilityRole="alert">
          <View style={[styles.bang, { backgroundColor: theme.danger }]}>
            <Text style={styles.bangText}>!</Text>
          </View>
          <Text style={[TYPE.body, styles.grow, { color: theme.text }]}>
            {t({
              th: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่",
              en: "Can't reach the server. Check the connection and try again.",
            })}
          </Text>
        </View>
      </Group>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    height: 84,
    borderRadius: RADIUS.card,
    paddingVertical: SPACE.m,
    paddingHorizontal: 14,
    justifyContent: "space-between",
  },
  tileInCard: { borderRadius: 14 },
  third: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  /** Three across a small Android phone: the words need the room. */
  thirdPhone: { paddingHorizontal: 10 },
  frame: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACE.m,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: SPACE.m,
    paddingHorizontal: SPACE.l,
  },
  frameDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  frameText: { flex: 1, minWidth: 0, gap: 2 },
  frameCount: {
    ...APP_FONT_STYLE,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  tileTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  count: { ...APP_FONT_STYLE, fontSize: 28, lineHeight: 31, fontVariant: ["tabular-nums"] },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingVertical: 14,
    paddingHorizontal: SPACE.l,
  },
  top: { alignItems: "flex-start" },
  grow: { flex: 1, minWidth: 0 },
  offline: { marginTop: SPACE.l },
  bang: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  bangText: { ...APP_FONT_STYLE, color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});

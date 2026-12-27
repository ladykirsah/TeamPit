import type { JobStatus } from "@l-shopee/core";
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { API_BASE } from "@/lib/config";
import { jobTone } from "@/lib/repairPage";
import { useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { ICON, STEP_ICON } from "../orders/icons";
import { RADIUS, SPACE, TYPE } from "../theme";

/** งานซ่อม's own line icons, on the 24-unit grid. */
export const JOB_ICON = {
  wrench: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7",
  history: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  back: STEP_ICON.back,
} as const;

/** A step's coloured dot and its words (the colour is only the dot's: design guide). */
export function StatusDot({ status, text }: { status: JobStatus; text: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.status}>
      <View style={[styles.dot, { backgroundColor: theme[jobTone(status)] }]} />
      <Text style={[TYPE.subhead, styles.shrink, { color: theme.text }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/** A label and its value that can't be tapped. */
export function PlainRow(props: { label: string; value: string; last?: boolean }) {
  const { theme } = useTheme();
  return (
    <View
      style={[styles.plain, !props.last && [styles.divider, { borderBottomColor: theme.border }]]}
    >
      <Text style={[TYPE.body, { color: theme.text }]}>{props.label}</Text>
      <Text style={[TYPE.body, styles.value, { color: theme.textMuted }]}>{props.value}</Text>
    </View>
  );
}

/** A small bold heading inside a sheet. */
export function SheetLabel({ text }: { text: string }) {
  const { theme } = useTheme();
  return <Text style={[TYPE.subhead, styles.label, { color: theme.text }]}>{text}</Text>;
}

/** The quiet 50-high button with an icon (ดูประวัติ, ย้อนกลับ, ยกเลิกงาน). */
export function QuietButton(props: {
  icon: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.quiet,
        { backgroundColor: pressed ? theme.border : theme.hover },
        props.disabled && styles.off,
      ]}
    >
      <LineIcon d={props.icon} color={theme.text} size={19} strokeWidth={2} />
      <Text style={[TYPE.body, { color: theme.text }]}>{props.label}</Text>
    </Pressable>
  );
}

/** The red words that take something off, under a sheet's boxes. */
export function RemoveLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.remove}>
      <Text style={[TYPE.body, { color: theme.danger }]}>{label}</Text>
    </Pressable>
  );
}

/** Rows to pick from, the picked ones with a ✓. */
export function PickRows<K extends string>(props: {
  rows: readonly { key: K; label: string }[];
  picked?: readonly K[];
  onPick: (key: K) => void;
}) {
  const { theme } = useTheme();
  return props.rows.map((r, i) => {
    const on = props.picked?.includes(r.key) ?? false;
    return (
      <Pressable
        key={r.key}
        onPress={() => props.onPick(r.key)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={[
          styles.pick,
          i < props.rows.length - 1 && [styles.divider, { borderBottomColor: theme.border }],
        ]}
      >
        <Text style={[TYPE.body, styles.grow, { color: theme.text }]}>{r.label}</Text>
        {on && <LineIcon d={ICON.check} color={theme.primary} size={18} strokeWidth={2.6} />}
      </Pressable>
    );
  });
}

/** A product's photo, or an icon when it has none. */
export function Thumb(props: { imageKey: string | null; icon: string; size: number }) {
  const { theme } = useTheme();
  const box = {
    width: props.size,
    height: props.size,
    borderRadius: RADIUS.thumb,
    backgroundColor: theme.bg,
  };
  return props.imageKey ? (
    <Image source={{ uri: `${API_BASE}/img/${props.imageKey}` }} style={box} />
  ) : (
    <View style={[box, styles.center]}>
      <LineIcon d={props.icon} color={theme.textMuted} size={Math.round(props.size * 0.44)} />
    </View>
  );
}

/** The grey round ＋ on a row; a ✓ for a moment once it went on. */
export function AddDot(props: { label: string; added: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      hitSlop={5}
      style={[styles.add, styles.center, { backgroundColor: theme.hover }]}
    >
      <LineIcon
        d={props.added ? ICON.check : ICON.plus}
        color={props.added ? theme.success : theme.text}
        size={16}
        strokeWidth={2.4}
      />
    </Pressable>
  );
}

/** One row of a list inside a Group, with the hairline under all but the last. */
export function ListRow({ last, children }: { last: boolean; children: ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.listRow, !last && [styles.divider, { borderBottomColor: theme.border }]]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1, minWidth: 0 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth },
  plain: {
    minHeight: 52,
    marginLeft: SPACE.l,
    paddingRight: SPACE.l,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  value: { flex: 1, textAlign: "right" },
  label: { fontWeight: "600", marginHorizontal: SPACE.xs },
  quiet: {
    height: 50,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.s,
  },
  off: { opacity: 0.45 },
  remove: { alignItems: "center", paddingVertical: SPACE.s },
  pick: {
    minHeight: 52,
    paddingHorizontal: SPACE.l,
    flexDirection: "row",
    alignItems: "center",
  },
  center: { alignItems: "center", justifyContent: "center" },
  add: { width: 34, height: 34, borderRadius: 17 },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: 10,
  },
});

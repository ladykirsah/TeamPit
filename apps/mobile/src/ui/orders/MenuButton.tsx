import type { Phrase } from "@l-shopee/shared/lang";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { SPACE, TYPE } from "../theme";
import { ICON } from "./icons";
import { MenuModal } from "../motion";

const DOWN = "M7 10l5 5 5-5";
const MENU_WIDTH = 250;
const ITEM_HEIGHT = 44;

interface MenuButtonProps<K extends string> {
  /** What the button says: the current choice. */
  label: string;
  /** A filter that is narrowing the list shows red, like every active choice (design guide). */
  on: boolean;
  options: readonly { key: K; label: Phrase }[];
  value: K;
  onPick: (key: K) => void;
  /** Read aloud before the choice, e.g. "ช่วงวันที่". */
  name: string;
}

/**
 * A small "label ▾" button that opens a short menu right under it (choice B, B3): one tap picks,
 * the menu closes, the list changes. The current choice has a tick.
 */
export function MenuButton<K extends string>(props: MenuButtonProps<K>) {
  const { theme } = useTheme();
  const { t } = useLang();
  const { width, height } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const fg = props.on ? theme.primary : theme.text;
  const current = props.options.find((o) => o.key === props.value);

  // Low on a short phone the menu moves up, so its last choice is never off the screen.
  const lowest = Math.max(SPACE.l, height - props.options.length * ITEM_HEIGHT - SPACE.l);

  const open = () =>
    anchor.current?.measureInWindow((x, y, _w, h) =>
      setAt({ x: Math.min(x, width - MENU_WIDTH - SPACE.l), y: Math.min(y + h + 6, lowest) }),
    );

  return (
    <>
      <View ref={anchor} collapsable={false}>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${props.name}: ${current ? t(current.label) : props.label}`}
          style={[
            styles.button,
            props.on
              ? { backgroundColor: theme.surface, borderColor: theme.primary, borderWidth: 1.5 }
              : { backgroundColor: theme.hover },
          ]}
        >
          <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
            {props.label}
          </Text>
          <LineIcon d={DOWN} color={fg} size={12} strokeWidth={2.6} />
        </Pressable>
      </View>
      <MenuModal visible={!!at} transparent onRequestClose={() => setAt(null)}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.08)" }]}
          onPress={() => setAt(null)}
          accessibilityRole="button"
          accessibilityLabel={t({ th: "ปิด", en: "Close" })}
        />
        {at && (
          <View
            accessibilityRole="menu"
            style={[
              styles.menu,
              { top: at.y, left: Math.max(SPACE.l, at.x), backgroundColor: theme.surface },
            ]}
          >
            {props.options.map((o, i) => (
              <Pressable
                key={o.key}
                onPress={() => {
                  setAt(null);
                  props.onPick(o.key);
                }}
                accessibilityRole="menuitem"
                accessibilityState={{ checked: o.key === props.value }}
                style={({ pressed }) => [
                  styles.item,
                  pressed && { backgroundColor: theme.hover },
                  i < props.options.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={styles.tick}>
                  {o.key === props.value && (
                    <LineIcon d={ICON.check} color={theme.text} size={18} strokeWidth={2.6} />
                  )}
                </View>
                <Text style={[styles.itemText, { color: theme.text }]}>{t(o.label)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </MenuModal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 32,
    paddingHorizontal: SPACE.m,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  text: { ...TYPE.subhead, maxWidth: 160 },
  menu: {
    position: "absolute",
    width: MENU_WIDTH,
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  item: {
    minHeight: ITEM_HEIGHT,
    paddingHorizontal: SPACE.l,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  tick: { width: 18 },
  itemText: { ...TYPE.body },
});

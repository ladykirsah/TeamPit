import { useRef, useState, type ComponentRef } from "react";
import {
  Image,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { API_BASE } from "@/lib/config";
import { slotAt, type Slot } from "@/lib/photoOrder";
import { leadAndRest } from "@/lib/productPage";
import { useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { ICON } from "../orders/icons";
import { SPACE, TYPE } from "../theme";
import type { EditPhoto, ProductFormState } from "./useProductEdit";
import { MenuModal } from "../motion";

const TILE = 74;
/** The computer's small photos, under the big one (DeskProductPage board 10b, A2). */
const SMALL_TILE = 72;
const MENU_WIDTH = 250;
export const CAMERA_ICON = "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z";
const ALBUM_ICON = "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9.5h.01";

/**
 * The photos at the top of แก้ไขสินค้า: each with ✕, the first marked รูปหลัก, then ＋ เพิ่มรูป, which
 * offers ถ่ายรูป (the phone's own camera) or เลือกจากคลังภาพ (its album) — canvas v194. `lead`: the
 * computer's form (A2, laid out like its product page): the first photo this big, the others small
 * under it; with no photo yet, that big square is เพิ่มรูป.
 */
export function PhotoStrip({ edit, lead }: { edit: ProductFormState; lead?: number }) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const open = () =>
    anchor.current?.measureInWindow((x, y, _w, h) =>
      setAt({ x: Math.min(x, width - MENU_WIDTH - SPACE.l), y: y + h + 6 }),
    );
  const choose = (source: "camera" | "library") => {
    setAt(null);
    edit.addPhoto(source);
  };
  // Drag a picture to another spot, as on Shopee Seller Centre (owner 8 Dec 2026). The computer
  // drags straight away; the phone holds a picture first, so the row still scrolls with a swipe.
  const views = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const slots = useRef<(Slot | null)[]>([]);
  const measure = () =>
    views.current.forEach((v, i) =>
      v?.measureInWindow((x, y, w, h) => {
        slots.current[i] = { x, y, width: w, height: h };
      }),
    );
  const held = useRef({ at: -1, over: -1, x0: 0, y0: 0 });
  const [drag, setDrag] = useState<{ at: number; over: number; x: number; y: number } | null>(null);
  const startDrag = (at: number, x0: number, y0: number) => {
    held.current = { at, over: at, x0, y0 };
    setDrag({ at, over: at, x: 0, y: 0 });
    measure();
  };
  // The held picture follows the pointer; the spot it would land on is outlined. It moves there
  // when let go (the computer's big first picture sits apart from the small ones).
  const moveDrag = (dx: number, dy: number) => {
    const h = held.current;
    if (h.at < 0) return;
    const over = slotAt(slots.current.slice(0, edit.photos.length), h.x0 + dx, h.y0 + dy);
    if (over >= 0) h.over = over;
    setDrag({ at: h.at, over: h.over, x: dx, y: dy });
  };
  const endDrag = () => {
    const h = held.current;
    if (h.at >= 0 && h.over >= 0 && h.over !== h.at) edit.movePhoto(h.at, h.over);
    held.current = { at: -1, over: -1, x0: 0, y0: 0 };
    setDrag(null);
  };
  const tile = (photo: EditPhoto, index: number, size: number) => (
    <View
      key={photo.id}
      ref={(v) => {
        views.current[index] = v;
      }}
      collapsable={false}
      onLayout={measure}
      style={drag?.at === index ? styles.lifted : null}
    >
      {drag && drag.over === index && drag.at !== index && (
        <View pointerEvents="none" style={[styles.dropSpot, { borderColor: theme.primary }]} />
      )}
      <Tile
        photo={photo}
        index={index}
        size={size}
        inside={!!lead}
        holdFirst={!lead}
        count={edit.photos.length}
        offset={drag?.at === index ? drag : null}
        onRemove={() => edit.removePhoto(photo.id)}
        onDragStart={(x0, y0) => startDrag(index, x0, y0)}
        onDragMove={moveDrag}
        onDragEnd={endDrag}
      />
    </View>
  );
  const add = (size: number) => (
    <View ref={anchor} collapsable={false}>
      <AddTile size={size} onPress={open} />
    </View>
  );
  const { lead: first, rest } = leadAndRest(edit.photos);
  return (
    <>
      {lead ? (
        <View style={[styles.lead, { width: lead }]}>
          {first ? tile(first, 0, lead) : add(lead)}
          {first && (
            <View style={styles.grid}>
              {rest.map((photo, i) => tile(photo, i + 1, SMALL_TILE))}
              {add(SMALL_TILE)}
            </View>
          )}
        </View>
      ) : (
        <ScrollView
          horizontal
          scrollEnabled={!drag}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
        >
          {edit.photos.map((photo, i) => tile(photo, i, TILE))}
          {add(TILE)}
        </ScrollView>
      )}
      <PhotoMenu at={at} onClose={() => setAt(null)} onPick={choose} />
    </>
  );
}

/** ถ่ายรูป · เลือกจากคลังภาพ, dropped under the tile that was tapped (`at`, in window points). */
export function PhotoMenu(props: {
  at: { x: number; y: number } | null;
  onClose: () => void;
  onPick: (source: "camera" | "library") => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const { at } = props;
  return (
    <MenuModal visible={!!at} transparent onRequestClose={props.onClose}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.08)" }]}
        onPress={props.onClose}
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
          <MenuItem
            label={t({ th: "ถ่ายรูป", en: "Take photo" })}
            icon={CAMERA_ICON}
            onPress={() => props.onPick("camera")}
          />
          <MenuItem
            label={t({ th: "เลือกจากคลังภาพ", en: "Choose from album" })}
            icon={ALBUM_ICON}
            onPress={() => props.onPick("library")}
            last
          />
        </View>
      )}
    </MenuModal>
  );
}

/** Where the photo menu drops for a tile: under it, kept on screen. */
export const MENU_WIDTH_PX = MENU_WIDTH;

/**
 * One photo with its ✕ (and รูปหลัก on the first). The phone's ✕ sits on the tile's corner; the
 * computer's (`inside`) sits just inside it, bigger on the big photo (A2).
 */
function Tile(props: {
  photo: EditPhoto;
  index: number;
  size: number;
  inside: boolean;
  /** The phone: hold the picture a moment before it moves. */
  holdFirst: boolean;
  count: number;
  /** Where the held picture is drawn, from its spot (null when it is not held). */
  offset: { x: number; y: number } | null;
  onRemove: () => void;
  onDragStart: (x0: number, y0: number) => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: () => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const { photo, index, size } = props;
  const latest = useRef(props);
  latest.current = props;
  const armed = useRef(false);
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        latest.current.count > 1 &&
        (!latest.current.holdFirst || armed.current) &&
        Math.abs(g.dx) + Math.abs(g.dy) > 4,
      onPanResponderGrant: (_e, g) => latest.current.onDragStart(g.x0, g.y0),
      onPanResponderMove: (_e, g) => latest.current.onDragMove(g.dx, g.dy),
      onPanResponderRelease: () => {
        armed.current = false;
        latest.current.onDragEnd();
      },
      onPanResponderTerminate: () => {
        armed.current = false;
        latest.current.onDragEnd();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  );
  const big = size > SMALL_TILE * 2;
  const chip = {
    backgroundColor: theme.surface,
    borderWidth: theme.cardLine,
    borderColor: theme.border,
  };
  return (
    <View
      {...responder.panHandlers}
      style={[
        { width: size, height: size },
        // No text selection while holding: the browser would end the drag (found on the phone).
        props.count > 1 &&
          ({ cursor: props.offset ? "grabbing" : "grab", userSelect: "none" } as object),
        props.offset && {
          transform: [
            { translateX: props.offset.x },
            { translateY: props.offset.y },
            // The big first picture shrinks to a small one while held, so the spots stay in view.
            { scale: size > SMALL_TILE * 2 ? SMALL_TILE / size : 1.04 },
          ],
          opacity: 0.92,
        },
      ]}
      accessibilityHint={
        props.count > 1
          ? t({ th: "ลากเพื่อย้ายตำแหน่งรูป", en: "Drag to move this photo" })
          : undefined
      }
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        disabled={!props.holdFirst || props.count < 2}
        delayLongPress={250}
        onLongPress={() => {
          armed.current = true;
        }}
        onPressOut={() => {
          if (!latest.current.offset) armed.current = false;
        }}
        accessibilityElementsHidden
      />
      <Image
        pointerEvents="none"
        {...({ draggable: false } as object)}
        source={{ uri: photo.kind === "saved" ? `${API_BASE}/img/${photo.imageKey}` : photo.uri }}
        resizeMode={big ? "contain" : "cover"}
        style={[
          styles.photo,
          { width: size, height: size, backgroundColor: theme.hover },
          big && [styles.bigPhoto, { borderColor: theme.border }],
        ]}
      />
      {props.index === 0 && (
        <View style={[styles.main, big && styles.mainBig, chip]}>
          <Text style={[big ? TYPE.footnote : TYPE.caption, { color: theme.text }]}>
            {t({ th: "รูปหลัก", en: "Main" })}
          </Text>
        </View>
      )}
      <Pressable
        onPress={props.onRemove}
        accessibilityRole="button"
        accessibilityLabel={t({
          th: `เอารูปที่ ${index + 1} ออก`,
          en: `Remove photo ${index + 1}`,
        })}
        hitSlop={6}
        style={[
          styles.remove,
          props.inside && (big ? styles.removeBig : styles.removeInside),
          chip,
        ]}
      >
        <LineIcon d={ICON.close} color={theme.text} size={11} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}

/** ＋ เพิ่มรูป: a dashed-looking square the size of a photo. */
function AddTile({ size, onPress }: { size: number; onPress: () => void }) {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.add,
        { width: size, height: size, borderColor: theme.textFaint, backgroundColor: theme.surface },
      ]}
    >
      <LineIcon d={ICON.plus} color={theme.text} size={20} strokeWidth={2} />
      <Text style={[TYPE.footnote, { color: theme.text }]}>
        {t({ th: "เพิ่มรูป", en: "Add photo" })}
      </Text>
    </Pressable>
  );
}

function MenuItem(props: { label: string; icon: string; onPress: () => void; last?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="menuitem"
      style={({ pressed }) => [
        styles.item,
        pressed && { backgroundColor: theme.hover },
        !props.last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.border,
        },
      ]}
    >
      <Text style={[TYPE.body, styles.grow, { color: theme.text }]}>{props.label}</Text>
      <LineIcon d={props.icon} color={theme.text} size={19} strokeWidth={1.8} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { gap: SPACE.s, paddingTop: SPACE.s, paddingRight: SPACE.l },
  // The held picture rides above its neighbours.
  lifted: { zIndex: 10 },
  dropSpot: {
    position: "absolute",
    left: -4,
    top: -4,
    right: -4,
    bottom: -4,
    borderRadius: 15,
    borderWidth: 2,
    zIndex: 5,
  },
  lead: { gap: SPACE.m },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: { borderRadius: 12 },
  // The big photo: square like the page's, with a thin edge so it shows on white (A2).
  bigPhoto: { borderRadius: 16, borderWidth: 1 },
  main: {
    position: "absolute",
    left: 4,
    bottom: 4,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  mainBig: { left: 10, bottom: 10, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 2 },
  remove: {
    position: "absolute",
    right: -4,
    top: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 1px 4px rgba(0,0,0,0.18)",
  } as never,
  removeInside: { right: 4, top: 4 },
  removeBig: { right: 10, top: 10, width: 24, height: 24, borderRadius: 12 },
  add: {
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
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
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
  },
  grow: { flex: 1 },
});

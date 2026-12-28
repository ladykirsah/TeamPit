import type { Phrase } from "@l-shopee/shared/lang";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { RISE_SETTLED_MS } from "@/lib/motion";
import type { ShopeeWorkItem } from "@/lib/homeApi";
import {
  HOME_TILES,
  doneLine,
  ordersTabRoute,
  shopeeChange,
  showsInsightButton,
  todayLine,
} from "@/lib/homePage";
import {
  HOME_MODES,
  JOB_STAGES,
  homeMode,
  showsModes,
  stageCount,
  stageRoute,
  type JobStage,
} from "@/lib/homeModes";
import type { OrderTab } from "@/lib/orderList";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { Group } from "../orders/parts";
import { ICON, STEP_ICON } from "../orders/icons";
import { Photo } from "../products/parts";
import { seesMoney } from "@/lib/homeToday";
import { DeskCard } from "../desk/DeskCard";
import { useWide } from "../desk/useWide";
import { JOB_ICON } from "../repair/parts";
import { useScreenChrome } from "../ScreenChrome";
import { SectionHeading } from "../SectionHeading";
import { Segmented } from "../Segmented";
import { CopyIcon } from "../staff/parts";
import { RADIUS, SPACE, TYPE, type Theme } from "../theme";
import { DeskHome } from "./DeskHome";
import { MechanicHome } from "./MechanicHome";
import { useHome } from "./useHome";
import { useStageCounts } from "./useStageCounts";
import { useTodayMoney } from "./useTodayMoney";
import { APP_FONT_STYLE } from "@/ui/appFont";
import { PressScale, riseStyle } from "@/ui/motion";
import { useReducedMotion } from "react-native-reanimated";
import { useShopReach } from "@/ui/ShopReach";

const TOAST_MS = 3500;
const CHART = "M3 3v18h18M7 15l4-4 3 3 6-6";
const TILE_ICON: Record<OrderTab, string> = {
  unpaid: ICON.pending,
  pending: ICON.pending,
  toship: ICON.box,
  shipped: ICON.truck,
  completed: ICON.check,
  cancelfail: ICON.ban,
  refundclaim: STEP_ICON.back,
};

const STAGE_ICON: Record<JobStage, string> = {
  checking: ICON.search,
  repairing: JOB_ICON.wrench,
  done: ICON.check,
};

/** The step dots' own colours on งานซ่อม. */
const stageColour = (stage: JobStage, theme: Theme) =>
  stage === "done" ? theme.success : stage === "repairing" ? theme.toShip : theme.primary;

/** Amber for a payment decision, blue for parcels to pack, grey for the rest (canvas v331). */
const tileColour = (tab: OrderTab, theme: Theme) =>
  tab === "pending" ? theme.waiting : tab === "toship" ? theme.toShip : theme.textMuted;

/**
 * หน้าหลัก (canvas v331, owner OK 4 Nov 2026): what's waiting — the four Orders tabs that need
 * someone, and the products whose stock Shopee still needs to hear about. Sign-in lands here.
 */
/** Pages whose frames already rose in this session. */
const SEEN = new Set<string>();

/** A ช่าง has their own หน้าหลัก (owner, 27 Dec 2026); the owner and admins keep the shop's. */
export function HomeScreen() {
  const auth = useAuth();
  return auth.status === "signed-in" && auth.staff.role === "mechanic" ? (
    <MechanicHome />
  ) : (
    <ModeHome />
  );
}

/** The date, and for the owner the two modes (28 Dec 2026); everyone else has only the page itself. */
function ModeHome() {
  const auth = useAuth();
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const wide = useWide();
  const reach = useShopReach();
  const params = useLocalSearchParams<{ mode?: string }>();
  const modes = auth.status === "signed-in" && showsModes(auth.staff.role, reach);
  const mode = modes ? homeMode(params.mode) : "online";
  return (
    <View>
      <Text style={[TYPE.subhead, styles.date, { color: theme.textMuted }]}>
        {t(todayLine(Date.now()))}
      </Text>
      {modes && (
        <View style={[styles.modes, wide && styles.modesWide]}>
          <Segmented
            label={t({ th: "โหมดหน้าหลัก", en: "Home mode" })}
            options={HOME_MODES.map((m) => ({ value: m.value, label: t(m.label) }))}
            value={mode}
            onChange={(next) => router.setParams({ mode: next })}
          />
        </View>
      )}
      {mode === "shop" ? <DenAirHome /> : <ShopHome />}
    </View>
  );
}

/** เด่นแอร์: how many cars are being checked, being repaired, and done. */
function DenAirHome() {
  const auth = useAuth();
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const wide = useWide();
  const { counts, offline } = useStageCounts(auth.status === "signed-in" ? auth.token : null);
  useScreenChrome(null, [], { layout: "full" });

  const title = t({ th: "งานซ่อม", en: "Repair jobs" });
  const more = {
    label: t({ th: "ดูงานซ่อม", en: "See repair jobs" }),
    onPress: () => router.push("/jobs" as never),
  };
  const tiles = JOB_STAGES.map((stage, i) => (
    <Tile
      key={stage.key}
      label={t(stage.label)}
      count={counts && stageCount(stage.key, counts)}
      icon={STAGE_ICON[stage.key]}
      colour={stageColour(stage.key, theme)}
      inCard={wide}
      third
      rise={i}
      play={false}
      onPress={() => router.push(stageRoute(stage.key, counts) as never)}
    />
  ));
  if (wide)
    return (
      <View style={styles.deskStages}>
        {offline && <Offline />}
        <DeskCard title={title} action={more}>
          <View style={styles.stagesWide}>{tiles}</View>
        </DeskCard>
      </View>
    );
  return (
    <View>
      {offline && <Offline />}
      <SectionHeading title={title} more={more} />
      <View style={styles.tiles}>{tiles}</View>
    </View>
  );
}

function ShopHome() {
  const auth = useAuth();
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const token = auth.status === "signed-in" ? auth.token : null;
  const role = auth.status === "signed-in" ? auth.staff.role : "mechanic";
  const home = useHome(token);
  const reach = useShopReach();
  const wide = useWide();
  const showsToday = wide && seesMoney(role);
  const today = useTodayMoney(token, showsToday);
  const [toast, setToast] = useState<Phrase | null>(null);
  // The to-do tiles rise in once, the first time Home shows this session (motion reference). It is
  // marked only once the wave is over, so a second mount on the way in still plays it.
  const [rise] = useState(() => !SEEN.has("home"));
  useEffect(() => {
    if (!rise) return;
    const done = setTimeout(() => SEEN.add("home"), RISE_SETTLED_MS);
    return () => clearTimeout(done);
  }, [rise]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const showToast = (said: Phrase) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(said);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  };

  const insight = showsInsightButton(role, reach);
  const insightLabel = t({ th: "ดูภาพรวม AirPlus", en: "AirPlus overview" });
  const openInsight = () => router.push("/insights" as never);
  useScreenChrome(
    // A computer puts ดูภาพรวม AirPlus beside the title (DeskHome board); a phone has it at the page's end.
    wide && insight ? { label: insightLabel, icon: CHART, onPress: openInsight } : null,
    !wide && insight
      ? [{ label: insightLabel, kind: "dark", icon: CHART, onPress: openInsight }]
      : [],
    // On a computer the cards sit side by side across the full width (DeskHome board).
    { toast: toast && { title: t(toast), detail: "" }, layout: "full" },
  );

  if (wide) {
    return (
      <View>
        <DeskHome
          home={home}
          role={role}
          today={today}
          showsToday={showsToday}
          onCopied={showToast}
          offline={home.offline ? <Offline /> : null}
          nothing={<NothingWaiting bare />}
          tile={(tab, inCard) => {
            const tile = HOME_TILES.find((x) => x.tab === tab)!;
            return (
              <Tile
                label={t(tile.label)}
                count={home.counts?.[tab] ?? null}
                icon={TILE_ICON[tab]}
                colour={tileColour(tab, theme)}
                inCard={inCard}
                rise={HOME_TILES.indexOf(tile)}
                play={rise}
                onPress={() => router.push(ordersTabRoute(tab) as never)}
              />
            );
          }}
        />
      </View>
    );
  }

  return (
    <View>
      {home.offline && <Offline />}

      <SectionHeading
        title={t({ th: "ต้องจัดการ", en: "To do" })}
        more={{
          label: t({ th: "ดูออเดอร์", en: "See orders" }),
          onPress: () => router.push("/orders" as never),
        }}
      />
      <View style={styles.tiles}>
        {HOME_TILES.map((tile) => (
          <Tile
            key={tile.tab}
            label={t(tile.label)}
            count={home.counts?.[tile.tab] ?? null}
            icon={TILE_ICON[tile.tab]}
            colour={tileColour(tile.tab, theme)}
            rise={HOME_TILES.indexOf(tile)}
            play={rise}
            onPress={() => router.push(ordersTabRoute(tile.tab) as never)}
          />
        ))}
      </View>

      {home.items && (
        <>
          <SectionHeading title={t({ th: "อัปเดตใน Shopee", en: "Update on Shopee" })} />
          {home.items.length === 0 ? (
            <NothingWaiting />
          ) : (
            <ShopeeList
              items={home.items}
              ticked={home.ticked}
              onToggle={home.toggle}
              onClear={home.clearDone}
              onCopied={showToast}
            />
          )}
        </>
      )}
    </View>
  );
}

function Tile(props: {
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
        props.third && styles.third,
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

function ShopeeList(props: {
  items: readonly ShopeeWorkItem[];
  ticked: readonly string[];
  onToggle: (productId: string) => void;
  onClear: () => void;
  onCopied: (said: Phrase) => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const done = props.ticked.length;
  return (
    <>
      <Group>
        {props.items.map((item, i) => {
          const on = props.ticked.includes(item.productId);
          return (
            // Pick B (owner, 4 Nov 2026): the photo, then the code to copy, how much to change, and
            // the name in grey on one line, so a long name never pushes the work down.
            <View key={item.productId} style={styles.row}>
              <Photo imageKey={item.imageKey} size={48} radius={10} />
              <View
                style={[
                  styles.rowBody,
                  i < props.items.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={styles.grow}>
                  <View style={styles.codeLine}>
                    <Text style={[TYPE.body, { color: theme.text }]}>{item.productRef}</Text>
                    <CopyIcon
                      value={item.productRef}
                      what={{ th: ` ${item.productRef} `, en: item.productRef }}
                      onCopied={props.onCopied}
                    />
                  </View>
                  <Text style={[TYPE.subhead, { color: theme.text }]}>
                    {t(shopeeChange(item.deltaSinceSync))}
                  </Text>
                  <Text style={[TYPE.subhead, { color: theme.textMuted }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                </View>
                <Pressable
                  onPress={() => props.onToggle(item.productId)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t({ th: `ทำแล้ว ${item.name}`, en: `Done: ${item.name}` })}
                  hitSlop={10}
                  style={[
                    styles.tick,
                    on
                      ? { backgroundColor: theme.primary }
                      : { borderWidth: 1.5, borderColor: theme.textFaint },
                  ]}
                >
                  {on && (
                    <LineIcon d={ICON.check} color={theme.onPrimary} size={14} strokeWidth={3} />
                  )}
                </Pressable>
              </View>
            </View>
          );
        })}
      </Group>
      {done > 0 && (
        <View style={styles.doneRow}>
          <Text style={[TYPE.footnote, styles.grow, { color: theme.textMuted }]}>
            {t(doneLine(done, props.items.length))}
          </Text>
          <Pressable onPress={props.onClear} accessibilityRole="button" hitSlop={10}>
            <Text style={[TYPE.footnote, { color: theme.primary }]}>
              {t({ th: "ล้างที่ทำแล้ว", en: "Clear done" })}
            </Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

/** `bare`: inside a computer card, so no card of its own. */
function NothingWaiting({ bare }: { bare?: boolean }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const note = (
    <View style={styles.note}>
      <View style={[styles.dot, { backgroundColor: theme.success }]}>
        <LineIcon d={ICON.check} color="#FFFFFF" size={15} strokeWidth={2.8} />
      </View>
      <View style={styles.grow}>
        <Text style={[TYPE.body, { color: theme.text }]}>
          {t({ th: "ไม่มีรายการต้องอัปเดต", en: "Nothing to update" })}
        </Text>
        <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
          {t({
            th: "สต็อกใน Shopee ตรงกับในร้านแล้ว",
            en: "Shopee's stock matches the shop's",
          })}
        </Text>
      </View>
    </View>
  );
  return bare ? note : <Group>{note}</Group>;
}

function Offline() {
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
  date: { marginTop: -SPACE.s, paddingHorizontal: 2 },
  modes: { marginTop: SPACE.l },
  modesWide: { width: 320 },
  deskStages: { gap: SPACE.xl, marginTop: SPACE.xl },
  stagesWide: { flexDirection: "row", gap: SPACE.m },
  third: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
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
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingLeft: SPACE.l },
  /** The text and the tick; its hairline starts after the photo, as on the drawing. */
  rowBody: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingVertical: 10,
    paddingRight: SPACE.l,
  },
  codeLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  grow: { flex: 1, minWidth: 0 },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  doneRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACE.s,
    marginHorizontal: SPACE.l,
  },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingVertical: 14,
    paddingHorizontal: SPACE.l,
  },
  top: { alignItems: "flex-start" },
  offline: { marginTop: SPACE.l },
  bang: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  bangText: { ...APP_FONT_STYLE, color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});

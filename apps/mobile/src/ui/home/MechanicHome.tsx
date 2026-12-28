import type { Phrase } from "@l-shopee/shared/lang";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { todayLine } from "@/lib/homePage";
import {
  EMPTY_FIND,
  carPicked,
  daysOffLine,
  foundLine,
  homePayMonths,
  inSystem,
  payLabel,
  quickResults,
  withSystem,
} from "@/lib/mechanicHome";
import { countBy, sizesLine, stockWords, type ProductRow } from "@/lib/productList";
import { OWN_PAY_ROUTE, PROFILE_ROUTE, ownPayMonthRoute } from "@/lib/profilePage";
import { personPayLine, thisMonth } from "@/lib/staffPage";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { Dot, Empty } from "../customers/parts";
import { DeskCard } from "../desk/DeskCard";
import { useWide } from "../desk/useWide";
import { LineIcon } from "../LineIcon";
import { ICON } from "../orders/icons";
import { Group } from "../orders/parts";
import { Sheet } from "../orders/Sheet";
import { CarSheet } from "../products/ListSheets";
import { FieldLine, LineBox, LinePick } from "../products/DeskFields";
import { InputRow, Photo, PickRow, SearchBox } from "../products/parts";
import { HINTS } from "../products/ProductFields";
import { useProductList, type ProductList } from "../products/useProductList";
import { useOwnDaysOff } from "../profile/useOwnProfile";
import { ChoiceRow } from "../pos/fields";
import { useScreenChrome } from "../ScreenChrome";
import { SectionHeading } from "../SectionHeading";
import { Chevron, LoadingRow, ValueRow } from "../staff/parts";
import { usePayments } from "../staff/useStaffData";
import { SPACE, TYPE } from "../theme";
import { JobStages } from "./JobStages";
import { Offline } from "./parts";
import { useStageCounts } from "./useStageCounts";

const MINE: Phrase = { th: "วันหยุดและเงินเดือน", en: "Days off and pay" };
const FIND: Phrase = { th: "ค้นหาสินค้า", en: "Find a product" };
const CODE: Phrase = { th: "รหัสสินค้า", en: "Product code" };
const TYPE_IT: Phrase = { th: "พิมพ์รหัส", en: "Type the code" };
const SYSTEM: Phrase = { th: "ระบบ", en: "System" };
const PART: Phrase = { th: "ชื่ออะไหล่", en: "Part name" };
const CAR: Phrase = { th: "รถ", en: "Car" };

/**
 * หน้าหลัก for a ช่าง (owner, 27 Dec 2026): *"Their days off and pay · quick search on product"* —
 * by รหัสสินค้า, or ระบบ then ชื่ออะไหล่ or รถ — under งานซ่อม's car counts (owner, 28 Dec 2026).
 * Nothing of the shop's orders.
 */
export function MechanicHome() {
  const { t } = useLang();
  const { theme } = useTheme();
  const wide = useWide();
  const auth = useAuth();
  const stages = useStageCounts(auth.status === "signed-in" ? auth.token : null);
  const jobs = <JobStages counts={stages.counts} play={false} />;
  useScreenChrome(null, [], { layout: "full" });
  const date = (
    <Text style={[TYPE.subhead, styles.date, { color: theme.textMuted }]}>
      {t(todayLine(Date.now()))}
    </Text>
  );
  if (wide)
    return (
      <View>
        {date}
        <View style={styles.page}>
          {stages.offline && <Offline />}
          {jobs}
          <DeskCard title={t(MINE)} pad={4}>
            <OwnRows />
          </DeskCard>
          <DeskCard title={t(FIND)} pad={4}>
            <QuickSearch bare />
          </DeskCard>
        </View>
      </View>
    );
  return (
    <View>
      {date}
      {stages.offline && <Offline />}
      {jobs}
      <SectionHeading title={t(MINE)} />
      <Group>
        <OwnRows />
      </Group>
      <SectionHeading title={t(FIND)} />
      <QuickSearch />
    </View>
  );
}

/** วันหยุดเดือนนี้ opens โปรไฟล์ของฉัน; a month of pay opens its record once it is paid. */
function OwnRows() {
  const router = useRouter();
  const { t } = useLang();
  const auth = useAuth();
  const off = useOwnDaysOff(thisMonth(Date.now()));
  const pay = usePayments(auth.status === "signed-in" ? auth.staff.userId : "");
  if (!off.days || !pay.months) {
    const retry = () => {
      void off.load();
      void pay.load();
    };
    return <LoadingRow failed={off.failed || pay.failed} onRetry={retry} />;
  }
  const months = homePayMonths(pay.months);
  return (
    <>
      <ValueRow
        label={t({ th: "วันหยุดเดือนนี้", en: "Days off this month" })}
        value={t(daysOffLine(off.days))}
        onPress={() => router.push(PROFILE_ROUTE as never)}
        right={<Chevron />}
        last={months.length === 0}
      />
      {months.map((m, i) => (
        <ValueRow
          key={m.period}
          label={t(payLabel(m.period))}
          value={t(personPayLine(m))}
          onPress={() =>
            router.push((m.paidAt == null ? OWN_PAY_ROUTE : ownPayMonthRoute(m.period)) as never)
          }
          right={<Chevron />}
          last={i === months.length - 1}
        />
      ))}
    </>
  );
}

type FindSheet = "system" | "type" | "car" | null;

/** `bare`: inside a computer card, so the results bring no card of their own. */
function QuickSearch({ bare }: { bare?: boolean }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const list = useProductList();
  const [find, setFind] = useState(EMPTY_FIND);
  const [sheet, setSheet] = useState<FindSheet>(null);
  const { filters } = find;
  const rows = list.rows;
  const shown = useMemo(() => (rows ? quickResults(rows, find) : null), [rows, find]);
  const mine = useMemo(() => inSystem(rows ?? [], filters.usage), [rows, filters.usage]);
  const setFilters: ProductList["setFilters"] = (next) =>
    setFind((f) => ({ ...f, filters: typeof next === "function" ? next(f.filters) : next }));
  const close = () => setSheet(null);

  if (!rows)
    return framed(bare, <LoadingRow failed={list.failed} onRetry={() => void list.load()} />);
  return (
    <View>
      {framed(
        bare,
        <FindForm
          bare={bare}
          code={find.q}
          onCode={(q) => setFind((f) => ({ ...f, q }))}
          picks={[
            {
              label: SYSTEM,
              value: filters.usage && list.label("usages", filters.usage),
              onPress: () => setSheet("system"),
            },
            {
              label: PART,
              value: filters.type && list.label("types", filters.type),
              onPress: () => setSheet("type"),
            },
            { label: CAR, value: carPicked(filters.car), onPress: () => setSheet("car") },
          ]}
        />,
      )}
      {shown && shown.length === 0 && (
        <Empty
          icon={ICON.search}
          title={t({ th: "ไม่มีสินค้าที่ตรงกับที่ค้นหา", en: "No product matches the search" })}
        />
      )}
      {shown && shown.length > 0 && (
        <>
          <Text
            style={[TYPE.subhead, styles.found, bare && styles.inset, { color: theme.textMuted }]}
          >
            {t(foundLine(shown.length))}
          </Text>
          {framed(
            bare,
            shown.map((r, i) => <FoundRow key={r.id} row={r} last={i === shown.length - 1} />),
          )}
        </>
      )}
      {sheet === "system" && (
        <PickOne
          title={t(SYSTEM)}
          search={t({ th: "ค้นระบบ", en: "Find a system" })}
          options={countBy(rows, (r) => r.usageName)}
          label={(v) => list.label("usages", v)}
          value={filters.usage}
          onPick={(v) => setFilters((f) => withSystem(f, v))}
          onClose={close}
        />
      )}
      {sheet === "type" && (
        <PickOne
          title={t(PART)}
          search={t({ th: "ค้นชื่ออะไหล่", en: "Find a part name" })}
          options={countBy(mine, (r) => r.typeName)}
          label={(v) => list.label("types", v)}
          value={filters.type}
          onPick={(type) => setFilters((f) => ({ ...f, type }))}
          onClose={close}
        />
      )}
      {sheet === "car" && (
        <CarSheet list={{ rows: mine, filters, setFilters, setSheet: () => close() }} />
      )}
    </View>
  );
}

const framed = (bare: boolean | undefined, body: ReactNode) =>
  bare ? <View>{body}</View> : <Group>{body}</Group>;

/** The four boxes, drawn as the เพิ่มสินค้า form draws its own (owner: *"make it default form to fill"*). */
function FindForm(props: {
  bare?: boolean;
  code: string;
  onCode: (v: string) => void;
  picks: readonly { label: Phrase; value: string | null; onPress: () => void }[];
}) {
  const { t } = useLang();
  const hint = t(HINTS.add.pick);
  const last = props.picks.length - 1;
  if (props.bare)
    return (
      <>
        <FieldLine label={t(CODE)}>
          <LineBox
            label={t(CODE)}
            value={props.code}
            placeholder={t(TYPE_IT)}
            onChange={props.onCode}
            width={170}
          />
        </FieldLine>
        {props.picks.map((p, i) => (
          <FieldLine key={p.label.en} label={t(p.label)} last={i === last}>
            <LinePick label={t(p.label)} value={p.value} hint={hint} onPress={p.onPress} />
          </FieldLine>
        ))}
      </>
    );
  return (
    <>
      <InputRow
        label={t(CODE)}
        value={props.code}
        placeholder={t(TYPE_IT)}
        boxWidth={190}
        onChange={props.onCode}
      />
      {props.picks.map((p, i) => (
        <ChoiceRow
          key={p.label.en}
          label={t(p.label)}
          value={p.value ?? hint}
          onPress={p.onPress}
          last={i === last}
        />
      ))}
    </>
  );
}

/** One choice with ล้าง and ✓, as สินค้า's ยี่ห้อ sheet works. */
function PickOne(props: {
  title: string;
  search: string;
  options: readonly { value: string; count: number }[];
  label: (value: string) => string;
  value: string | null;
  onPick: (value: string | null) => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const [pick, setPick] = useState(props.value);
  const [q, setQ] = useState("");
  const use = (v: string | null) => {
    props.onPick(v);
    props.onClose();
  };
  const typed = q.trim().toLowerCase();
  const options = props.options.filter((o) => props.label(o.value).toLowerCase().includes(typed));
  return (
    <Sheet
      title={props.title}
      left={{ label: t({ th: "ล้าง", en: "Clear" }), onPress: () => use(null) }}
      onClose={props.onClose}
      onDone={() => use(pick)}
      tall
    >
      <SearchBox value={q} onChange={setQ} placeholder={props.search} />
      <Group>
        {options.map((o, i) => (
          <PickRow
            key={o.value}
            label={props.label(o.value)}
            count={o.count}
            checked={pick === o.value}
            onPress={() => setPick(pick === o.value ? null : o.value)}
            last={i === options.length - 1}
          />
        ))}
      </Group>
    </Sheet>
  );
}

/** Photo, name, code and what is left; a tap opens the product. */
function FoundRow({ row, last }: { row: ProductRow; last: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const stock = stockWords(row);
  const sizes = sizesLine(row);
  return (
    <Pressable
      onPress={() => router.push(`/products/${encodeURIComponent(row.id)}` as never)}
      accessibilityRole="link"
      accessibilityLabel={row.name}
      style={styles.row}
    >
      <Photo imageKey={row.imageKey} size={48} radius={10} />
      <View
        style={[
          styles.rowBody,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.grow}>
          <Text style={[TYPE.body, { color: theme.text }]}>{row.productRef}</Text>
          <Text style={[TYPE.subhead, { color: theme.text }]} numberOfLines={2}>
            {row.name}
          </Text>
          <View style={styles.stock}>
            {stock.level === "low" && <Dot color={theme.waiting} />}
            {stock.level === "out" && <Dot color={theme.textFaint} />}
            <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
              {[t(stock.text), sizes && t(sizes)].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </View>
        <LineIcon d={ICON.chevron} color={theme.textFaint} size={15} strokeWidth={2.4} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  date: { marginTop: -SPACE.s, paddingHorizontal: 2 },
  page: { gap: SPACE.xl, marginTop: SPACE.xl },
  /** Lines the search box up with the card's title and rows. */
  inset: { paddingHorizontal: SPACE.l },
  found: { marginTop: SPACE.l, marginBottom: SPACE.s, marginHorizontal: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, paddingLeft: SPACE.l },
  rowBody: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    paddingVertical: 10,
    paddingRight: SPACE.l,
  },
  grow: { flex: 1, minWidth: 0 },
  stock: { flexDirection: "row", alignItems: "center", gap: 6 },
});

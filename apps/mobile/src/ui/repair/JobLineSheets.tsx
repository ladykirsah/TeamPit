import type { Phrase } from "@l-shopee/shared/lang";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { parseTimeField } from "@/lib/bannerPage";
import { API_BASE } from "@/lib/config";
import { formatBaht } from "@/lib/money";
import { clockTime, startOfDay } from "@/lib/orderList";
import type { ProductRow } from "@/lib/posApi";
import { addLine, changeLine, removeLine, type JobLine, type NewLine } from "@/lib/repairApi";
import {
  arrivalAt,
  lineBoxes,
  lineChange,
  linePhotoAndCode,
  partName,
  partToAdd,
  searchAllParts,
  typedLine,
  type LineBoxes,
} from "@/lib/repairPage";
import { lookupPart } from "@/lib/scanApi";
import { rowSizeCode } from "@/lib/sizeLine";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { TimeBox } from "../banners/TimeBox";
import { BigButton } from "../BigButton";
import { CodeCopy } from "../CodeCopy";
import { LineIcon } from "../LineIcon";
import { DateBox } from "../orders/DateBox";
import { ICON } from "../orders/icons";
import { Group } from "../orders/parts";
import { Sheet } from "../orders/Sheet";
import { ChoiceRow, FieldError, FieldRow } from "../pos/fields";
import { usePos } from "../pos/PosSessionProvider";
import { CameraBox } from "../scan/CameraBox";
import { RADIUS, SPACE, TYPE } from "../theme";
import { AddDot, ListRow, PlainRow, RemoveLink, SheetLabel, Thumb } from "./parts";
import type { JobPage } from "./useJob";
import { useSheetSave } from "./useSheetSave";

/** How many matches are drawn at once; the count above them is always the full number. */
const SHOWN = 60;
const ADDED_MS = 1200;

/** The shop's parts by name or code, or a scan. Sold-out ones show but can't be picked. */
function PartSearch(props: {
  jobCar: string | null;
  onPick: (p: ProductRow) => void;
  added?: string | null;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const auth = useAuth();
  const { products } = usePos().data;
  const [typed, setTyped] = useState("");
  const [camera, setCamera] = useState(false);
  const [why, setWhy] = useState<Phrase | null>(null);
  const found = searchAllParts(products, typed);

  const onCode = async (code: string) => {
    setCamera(false);
    try {
      const token = auth.status === "signed-in" ? auth.token : "";
      const part = await lookupPart(fetch, API_BASE, token, code);
      const row = part && products.find((p) => p.variantId === part.variantId);
      if (row && row.onHand > 0) props.onPick(row);
      else if (row) setWhy({ th: `หมด: ${code}`, en: `Out of stock: ${code}` });
      else setWhy({ th: `ไม่พบสินค้า ${code}`, en: `No product ${code}` });
    } catch {
      setWhy({ th: "สแกนไม่ได้ ค้นด้วยชื่อแทน", en: "Scan failed; search by name instead" });
    }
  };

  return (
    <>
      <View
        style={[
          styles.search,
          {
            backgroundColor: theme.surface,
            borderWidth: theme.cardLine,
            borderColor: theme.border,
          },
        ]}
      >
        <LineIcon d={ICON.search} color={theme.textMuted} size={18} />
        <TextInput
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setWhy(null);
          }}
          placeholder={t({ th: "ชื่อ หรือรหัสสินค้า", en: "Name or code" })}
          placeholderTextColor={theme.textFaint}
          accessibilityLabel={t({ th: "ค้นหาสินค้า", en: "Search parts" })}
          style={[TYPE.body, styles.searchInput, { color: theme.text }]}
        />
        <Pressable
          onPress={() => {
            setCamera((on) => !on);
            setWhy(null);
          }}
          accessibilityRole="button"
          accessibilityLabel={t({ th: "สแกน", en: "Scan" })}
          hitSlop={12}
        >
          <LineIcon d={ICON.scan} color={theme.text} size={20} />
        </Pressable>
      </View>
      {camera && <CameraBox height={142} showHint={false} onCode={(c) => void onCode(c)} />}
      {why && <FieldError text={t(why)} />}
      {typed.trim() !== "" && (
        <>
          <SheetLabel text={t({ th: `พบ ${found.length} รายการ`, en: `${found.length} found` })} />
          {found.length > 0 && (
            <Group>
              {found.slice(0, SHOWN).map((p, i, shown) => (
                <PartRow
                  key={p.variantId}
                  part={p}
                  jobCar={props.jobCar}
                  last={i === shown.length - 1}
                  added={props.added === p.variantId}
                  onPick={() => props.onPick(p)}
                />
              ))}
            </Group>
          )}
        </>
      )}
    </>
  );
}

/** The name and the price lead; the code is the small line between them. */
function PartRow(props: {
  part: ProductRow;
  jobCar: string | null;
  last: boolean;
  added: boolean;
  onPick: () => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const p = props.part;
  const { code, tag } = rowSizeCode(p);
  const name = t(partName(p, props.jobCar));
  const out = p.onHand <= 0;
  return (
    <ListRow last={props.last}>
      <View style={out && styles.out}>
        <Thumb imageKey={p.imageKey} icon={ICON.box} size={48} />
      </View>
      <View style={[styles.grow, out && styles.out]}>
        <Text style={[TYPE.headline, { color: theme.text }]} numberOfLines={2}>
          {name}
        </Text>
        {code ? (
          <CodeCopy code={code} tag={tag} style={[TYPE.footnote, { color: theme.textMuted }]} />
        ) : null}
        <Text style={[TYPE.headline, { color: theme.text }]}>
          {formatBaht(p.offlinePriceSatang)}
        </Text>
      </View>
      {out ? (
        <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
          {t({ th: "หมด", en: "Out of stock" })}
        </Text>
      ) : (
        <AddDot
          label={t({ th: `เพิ่ม ${name}`, en: `Add ${name}` })}
          added={props.added}
          onPress={props.onPick}
        />
      )}
    </ListRow>
  );
}

/** Lines go on one by one while the sheet stays open; the row just added shows a ✓. */
function useAdding(page: JobPage) {
  const [added, setAdded] = useState<string | null>(null);
  const [why, setWhy] = useState<Phrase | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  const add = async (key: string, line: NewLine): Promise<boolean> => {
    setWhy(null);
    const how = await page.save((f, base, token, id) => addLine(f, base, token, id, line), true);
    if (how === "busy") return false;
    if (how !== "saved") {
      setWhy(how);
      return false;
    }
    if (timer.current) clearTimeout(timer.current);
    setAdded(key);
    timer.current = setTimeout(() => setAdded(null), ADDED_MS);
    return true;
  };
  return { added, why, add };
}

/** The boxes for something not in the list, and its grey button. */
function TypedLine(props: {
  kind: "part" | "service";
  heading: Phrase;
  nameLabel: Phrase;
  namePlaceholder: Phrase;
  onAdd: (line: NewLine) => Promise<boolean>;
}) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [problem, setProblem] = useState<{ name?: Phrase; price?: Phrase }>({});
  const add = async () => {
    const read = typedLine(props.kind, name, price);
    if ("problem" in read) return setProblem(read.problem);
    if (!(await props.onAdd(read.line))) return;
    setName("");
    setPrice("");
  };
  return (
    <>
      <SheetLabel text={t(props.heading)} />
      <Group>
        <FieldRow
          label={t(props.nameLabel)}
          value={name}
          placeholder={t(props.namePlaceholder)}
          onChange={(v) => {
            setName(v);
            setProblem({});
          }}
          error={problem.name && t(problem.name)}
        />
        <FieldRow
          label={t({ th: "ราคา ฿", en: "Price ฿" })}
          value={price}
          placeholder="0"
          keyboardType="decimal-pad"
          onChange={(v) => {
            setPrice(v);
            setProblem({});
          }}
          error={problem.price && t(problem.price)}
          last
        />
      </Group>
      <BigButton
        label={t({ th: "เพิ่มรายการนี้", en: "Add it" })}
        kind="grey"
        onPress={() => void add()}
      />
    </>
  );
}

/** เพิ่มสินค้า: one of the shop's parts, or one typed by name that isn't in the system yet. */
export function AddJobPartSheet({ page, onClose }: { page: JobPage; onClose: () => void }) {
  const { t } = useLang();
  const { added, why, add } = useAdding(page);
  return (
    <Sheet
      title={t({ th: "เพิ่มสินค้า", en: "Add part" })}
      closeLabel={t({ th: "เสร็จ", en: "Done" })}
      onClose={onClose}
      tall
    >
      <PartSearch
        jobCar={page.job?.vehicle ?? null}
        added={added}
        onPick={(p) => void add(p.variantId ?? "", partToAdd(p))}
      />
      {why && <FieldError text={t(why)} />}
      <TypedLine
        kind="part"
        heading={{ th: "ไม่มีในระบบ (พิมพ์เอง)", en: "Not in the system (type it)" }}
        nameLabel={{ th: "ชื่ออะไหล่", en: "Part name" }}
        namePlaceholder={{ th: "เช่น ท่อแอร์", en: "e.g. air hose" }}
        onAdd={(line) => add("typed", line)}
      />
      {added === "typed" && <Added />}
    </Sheet>
  );
}

/** เพิ่มบริการ: one of the shop's services, or one typed in. */
export function AddJobServiceSheet({ page, onClose }: { page: JobPage; onClose: () => void }) {
  const { t, lang } = useLang();
  const { theme } = useTheme();
  const { services } = usePos().data;
  const { added, why, add } = useAdding(page);
  return (
    <Sheet
      title={t({ th: "เพิ่มบริการ", en: "Add service" })}
      closeLabel={t({ th: "เสร็จ", en: "Done" })}
      onClose={onClose}
      tall
    >
      {services.length > 0 && (
        <>
          <SheetLabel text={t({ th: "บริการของร้าน", en: "The shop's services" })} />
          <Group>
            {services.map((s, i) => {
              const name = lang === "en" && s.nameEn ? s.nameEn : s.name;
              const line: NewLine = {
                lineType: "service",
                productVariantId: null,
                description: s.name,
                quantity: 1,
                unitPriceSatang: s.basePriceSatang,
              };
              return (
                <ListRow key={s.id} last={i === services.length - 1}>
                  <Text style={[TYPE.body, styles.grow, { color: theme.text }]}>{name}</Text>
                  <Text style={[TYPE.body, { color: theme.textMuted }]}>
                    {formatBaht(s.basePriceSatang)}
                  </Text>
                  <AddDot
                    label={t({ th: `เพิ่ม ${name}`, en: `Add ${name}` })}
                    added={added === s.id}
                    onPress={() => void add(s.id, line)}
                  />
                </ListRow>
              );
            })}
          </Group>
        </>
      )}
      {why && <FieldError text={t(why)} />}
      <TypedLine
        kind="service"
        heading={{ th: "รายการอื่น (พิมพ์เอง)", en: "Something else (type it)" }}
        nameLabel={{ th: "ชื่อรายการ", en: "Name" }}
        namePlaceholder={{ th: "เช่น ค่าแรง", en: "e.g. Labour" }}
        onAdd={(line) => add("typed", line)}
      />
      {added === "typed" && <Added />}
    </Sheet>
  );
}

function Added() {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <View style={styles.added} accessibilityRole="alert">
      <LineIcon d={ICON.check} color={theme.success} size={16} strokeWidth={2.4} />
      <Text style={[TYPE.subhead, { color: theme.text }]}>
        {t({ th: "เพิ่มแล้ว", en: "Added" })}
      </Text>
    </View>
  );
}

/**
 * แก้รายการ: price, quantity and discount. A part still waiting also gets the day and time it
 * arrives, and, when it was typed by hand, its product in the system.
 */
export function JobLineSheet(props: { page: JobPage; line: JobLine; onClose: () => void }) {
  const { page, line, onClose } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  const { products } = usePos().data;
  const [boxes, setBoxes] = useState<LineBoxes>(() => lineBoxes(line));
  const [problem, setProblem] = useState<Partial<Record<keyof LineBoxes, Phrase>>>({});
  const [day, setDay] = useState(line.expectedAt === null ? null : startOfDay(line.expectedAt));
  const [time, setTime] = useState(line.expectedAt === null ? "" : clockTime(line.expectedAt));
  const [product, setProduct] = useState<ProductRow | null>(null);
  const [linking, setLinking] = useState(false);
  const { why, setWhy, run } = useSheetSave(onClose);

  const waiting = line.state === "waiting";
  // A part taken off the shelf keeps its number: it comes off the job and goes on again.
  const counted = line.state === "taken" && line.lineType === "part";
  const { code, onHand } = linePhotoAndCode(line, products);
  const error = (p?: Phrase) => (p ? t(p) : null);
  const put = (next: Partial<LineBoxes>) => {
    setBoxes((b) => ({ ...b, ...next }));
    setProblem({});
  };

  const save = () => {
    const read = lineChange(line, boxes);
    if ("problem" in read) return setProblem(read.problem);
    const arrives = waiting ? arrivalAt(day, parseTimeField(time)) : { at: line.expectedAt };
    if ("problem" in arrives) return setWhy(arrives.problem);
    const change = {
      ...read.change,
      ...(arrives.at === line.expectedAt ? {} : { expectedAt: arrives.at }),
      ...(product?.variantId ? { productVariantId: product.variantId } : {}),
    };
    if (Object.keys(change).length === 0) return onClose();
    void run(page.save((f, base, token, id) => changeLine(f, base, token, id, line.id, change)));
  };

  if (linking) {
    return (
      <LinkSheet
        jobCar={page.job?.vehicle ?? null}
        onPick={(p) => {
          setProduct(p);
          setLinking(false);
        }}
        onBack={() => setLinking(false)}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet
      title={
        waiting
          ? t({ th: "อะไหล่ที่รอ", en: "Waiting for this part" })
          : t({ th: "แก้รายการ", en: "Edit item" })
      }
      onClose={onClose}
    >
      <View>
        <Text style={[TYPE.headline, { color: theme.text }]}>{line.description}</Text>
        {code ? (
          <CodeCopy
            code={code}
            after={` · ${t({ th: `เหลือ ${onHand ?? 0}`, en: `${onHand ?? 0} left` })}`}
            style={[TYPE.subhead, { color: theme.textMuted }]}
          />
        ) : null}
      </View>
      {waiting && (
        <Arrives
          day={day}
          time={time}
          onDay={(d) => {
            setDay(d);
            setWhy(null);
          }}
          onTime={(text) => {
            setTime(text);
            setWhy(null);
          }}
        />
      )}
      <Group>
        {waiting && !line.productVariantId && (
          <ChoiceRow
            label={t({ th: "สินค้าในระบบ", en: "Product" })}
            value={product?.name ?? t({ th: "เลือกสินค้า", en: "Pick a product" })}
            onPress={() => setLinking(true)}
          />
        )}
        <FieldRow
          label={t({ th: "ราคาต่อชิ้น ฿", en: "Unit price ฿" })}
          value={boxes.price}
          placeholder="0"
          keyboardType="decimal-pad"
          onChange={(price) => put({ price })}
          error={error(problem.price)}
        />
        {counted ? (
          <PlainRow label={t({ th: "จำนวน", en: "Quantity" })} value={boxes.quantity} />
        ) : (
          <FieldRow
            label={t({ th: "จำนวน", en: "Quantity" })}
            value={boxes.quantity}
            placeholder="1"
            keyboardType="number-pad"
            onChange={(quantity) => put({ quantity })}
            error={error(problem.quantity)}
          />
        )}
        <FieldRow
          label={t({ th: "ส่วนลด ฿", en: "Discount ฿" })}
          value={boxes.discount}
          placeholder="0"
          keyboardType="decimal-pad"
          onChange={(discount) => put({ discount })}
          error={error(problem.discount)}
          last
        />
      </Group>
      {why && <FieldError text={t(why)} />}
      <RemoveLink
        label={t({ th: "ลบรายการนี้", en: "Remove this item" })}
        onPress={() =>
          void run(page.save((f, base, token, id) => removeLine(f, base, token, id, line.id), true))
        }
      />
      <BigButton label={t({ th: "บันทึก", en: "Save" })} onPress={save} />
    </Sheet>
  );
}

/** ของมาถึง: the day and time a part should arrive. */
function Arrives(props: {
  day: number | null;
  time: string;
  onDay: (day: number | null) => void;
  onTime: (text: string) => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <Group>
      <View style={styles.arrives}>
        <Text style={[TYPE.body, styles.grow, { color: theme.text }]}>
          {t({ th: "ของมาถึง", en: "Arrives" })}
        </Text>
        <DateBox value={props.day} onChange={props.onDay} label={t({ th: "วันที่", en: "Date" })} />
        <TimeBox
          value={props.time}
          onChange={(_, text) => props.onTime(text)}
          label={t({ th: "เวลา", en: "Time" })}
        />
      </View>
    </Group>
  );
}

/** รออะไหล่: a part that has to be ordered, its price, and when it should arrive. */
export function WaitPartSheet({ page, onClose }: { page: JobPage; onClose: () => void }) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState("");
  const [problem, setProblem] = useState<{ name?: Phrase; price?: Phrase }>({});
  const { why, setWhy, run } = useSheetSave(onClose);
  const typing = () => {
    setProblem({});
    setWhy(null);
  };
  const save = () => {
    const read = typedLine("part", name, price);
    if ("problem" in read) return setProblem(read.problem);
    const arrives = arrivalAt(day, parseTimeField(time));
    if ("problem" in arrives) return setWhy(arrives.problem);
    const line = { ...read.line, expectedAt: arrives.at };
    void run(page.save((f, base, token, id) => addLine(f, base, token, id, line), true));
  };
  return (
    <Sheet title={t({ th: "รออะไหล่", en: "Wait for a part" })} onClose={onClose}>
      <Group>
        <FieldRow
          label={t({ th: "ชื่ออะไหล่", en: "Part name" })}
          value={name}
          placeholder={t({ th: "เช่น ท่อแอร์", en: "e.g. air hose" })}
          onChange={(v) => {
            setName(v);
            typing();
          }}
          error={problem.name && t(problem.name)}
        />
        <FieldRow
          label={t({ th: "ราคา ฿", en: "Price ฿" })}
          value={price}
          placeholder="0"
          keyboardType="decimal-pad"
          onChange={(v) => {
            setPrice(v);
            typing();
          }}
          error={problem.price && t(problem.price)}
          last
        />
      </Group>
      <Arrives
        day={day}
        time={time}
        onDay={(d) => {
          setDay(d);
          typing();
        }}
        onTime={(text) => {
          setTime(text);
          typing();
        }}
      />
      {why && <FieldError text={t(why)} />}
      <BigButton label={t({ th: "บันทึก", en: "Save" })} onPress={save} />
    </Sheet>
  );
}

/** สินค้าในระบบ: which product a part typed by hand really is, or a new one. */
function LinkSheet(props: {
  jobCar: string | null;
  onPick: (p: ProductRow) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const auth = useAuth();
  const router = useRouter();
  // เพิ่มสินค้า is closed to a mechanic, so no row leads there.
  const mayAdd = auth.status === "signed-in" && auth.staff.role !== "mechanic";
  return (
    <Sheet
      title={t({ th: "สินค้าในระบบ", en: "Product" })}
      left={{ label: t({ th: "‹ กลับ", en: "‹ Back" }), onPress: props.onBack }}
      onClose={props.onClose}
      tall
    >
      <PartSearch jobCar={props.jobCar} onPick={props.onPick} />
      {mayAdd && (
        <Group>
          <ChoiceRow
            label={t({ th: "＋ เพิ่มสินค้าใหม่", en: "＋ Add a new product" })}
            action
            onPress={() => router.push("/products/new" as never)}
            last
          />
        </Group>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  search: {
    height: 44,
    borderRadius: RADIUS.field,
    paddingHorizontal: SPACE.m,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
  },
  out: { opacity: 0.4 },
  searchInput: { flex: 1, minWidth: 0, outlineStyle: "none" } as never,
  arrives: {
    minHeight: 52,
    paddingHorizontal: SPACE.l,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
  },
  added: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});

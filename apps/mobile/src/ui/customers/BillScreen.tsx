import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { oldVisitPaper, reprintBill } from "@/lib/billReprint";
import { shopWords } from "@/lib/billShop";
import { carPath, lineSub, longDate, oldVisitRows, payWord, phonesOf } from "@/lib/customerPage";
import { formatBaht } from "@/lib/money";
import { useLang, useTheme } from "../AppProviders";
import { BigButton } from "../BigButton";
import { Group, Row, SectionTitle, SmallButton } from "../orders/parts";
import { BillDoc, OldBillDoc } from "../pos/BillDoc";
import { usePos } from "../pos/PosSessionProvider";
import { saveDoc, shareDoc } from "../pos/saveDoc";
import { useScreenChrome } from "../ScreenChrome";
import { RADIUS, SPACE, TYPE } from "../theme";
import { useCarPage } from "./useCarPage";

const OUTLINE = 2;

/**
 * หน้าบิล (canvas v151): one visit's items with brand, price × quantity and total; พิมพ์ซ้ำ / ส่ง.
 * A visit from the old history: its date and every line, saved as a bill in PDF or PNG.
 */
export function BillScreen() {
  const { t, lang } = useLang();
  const { theme } = useTheme();
  // A car is its plate AND its province (plan 13.11).
  const {
    plate = "",
    bill = "",
    province = "",
  } = useLocalSearchParams<{ plate: string; bill: string; province?: string }>();
  const page = useCarPage(plate, province);
  const pos = usePos();
  const node = useRef<ComponentRef<typeof View>>(null);
  const [toast, setToast] = useState<{ title: string; detail: string } | null>(null);
  const sale = page.detail?.history.find((s) => s.id === bill) ?? null;
  const old = page.detail?.legacy.find((e) => e.id === bill) ?? null;
  const shownPlate = page.detail?.customer?.licensePlate ?? plate;

  const send = () => {
    if (!node.current || !sale) return;
    shareDoc(node.current, `${sale.saleNumber ?? "bill"}.png`).catch((e: Error) =>
      setToast({ title: t({ th: "ทำไม่ได้", en: "Could not do it" }), detail: e.message }),
    );
  };

  const saving = useRef(false);
  const save = async (kind: "pdf" | "png") => {
    if (saving.current || !node.current || !old) return; // two quick taps save one file
    saving.current = true;
    setToast(null);
    const day = new Date(old.happenedAt).toLocaleDateString("en-CA");
    try {
      await saveDoc(kind, node.current, `${shownPlate} ${day}.${kind}`);
    } catch {
      setToast({
        title: t({ th: "บันทึกไม่สำเร็จ", en: "Not saved" }),
        detail: t({ th: "ลองอีกครั้ง", en: "Try again" }),
      });
    } finally {
      saving.current = false;
    }
  };

  useScreenChrome(
    null,
    sale ? [{ label: t({ th: "พิมพ์ซ้ำ / ส่ง", en: "Reprint / send" }), onPress: send }] : [],
    {
      back: {
        label: shownPlate,
        onPress: () =>
          router.canGoBack() ? router.back() : router.replace(carPath(plate, province) as never),
      },
      ownTitle: true,
      toast,
    },
  );

  if (old) {
    const all = oldVisitRows(old.lines);
    const rows = all.filter((r) => !r.total);
    const total = all.find((r) => r.total);
    const c = page.detail!.customer;
    return (
      <View>
        <VisitTitle at={old.happenedAt} sub={t({ th: "ประวัติเก่า", en: "Old record" })} />
        <SectionTitle text={t({ th: "รายการ", en: "Items" })} />
        {rows.length > 0 && (
          <Group>
            {rows.map(({ label, code, value }, i) => (
              <Row
                key={`${i}-${label}`}
                label={label}
                code={code}
                value={value}
                last={i === rows.length - 1}
              />
            ))}
          </Group>
        )}
        {total && (
          // The total pops: its own frame with an orange outline (owner, 30 Dec 2026).
          <View
            style={[styles.total, { backgroundColor: theme.surface, borderColor: theme.button }]}
          >
            <Text style={[TYPE.headline, styles.totalLabel, { color: theme.text }]}>
              {total.label}
            </Text>
            <Text style={[TYPE.title2, styles.money, { color: theme.text }]}>{total.value}</Text>
          </View>
        )}
        <View style={styles.saves}>
          <View style={styles.half}>
            <BigButton
              label={t({ th: "บันทึกบิล PDF", en: "Save bill PDF" })}
              kind="grey"
              onPress={() => void save("pdf")}
            />
          </View>
          <View style={styles.half}>
            <BigButton
              label={t({ th: "บันทึกบิล PNG", en: "Save bill PNG" })}
              kind="grey"
              onPress={() => void save("png")}
            />
          </View>
        </View>
        <View style={styles.offscreen} pointerEvents="none" aria-hidden>
          <OldBillDoc
            paper={oldVisitPaper(old.lines)}
            at={old.happenedAt}
            car={{
              plate: shownPlate,
              province: c?.plateProvince ?? province,
              model: c?.carModel ?? "",
            }}
            who={[c?.customerName?.trim(), phonesOf(c?.phone ?? null).join(", ")]
              .filter(Boolean)
              .join(" · ")}
            shopName={shopWords(pos.data.shop, lang).name}
            lang={lang}
            ref={node}
          />
        </View>
      </View>
    );
  }
  if (!sale) {
    if (page.failed && !page.detail) {
      return (
        <View style={styles.retry}>
          <Text style={[TYPE.subhead, { flex: 1, color: theme.text }]}>
            {t({ th: "โหลดบิลนี้ไม่ได้", en: "This bill did not load" })}
          </Text>
          <SmallButton
            label={t({ th: "ลองอีกครั้ง", en: "Try again" })}
            onPress={() => void page.load()}
          />
        </View>
      );
    }
    return page.detail ? (
      <Text style={[TYPE.subhead, styles.gone, { color: theme.textMuted }]}>
        {t({ th: "ไม่พบบิลนี้", en: "This bill was not found" })}
      </Text>
    ) : (
      <ActivityIndicator color={theme.textMuted} style={{ marginTop: SPACE.xxxl }} />
    );
  }
  const paid = payWord(sale.paymentMethod);
  return (
    <View>
      <VisitTitle at={sale.createdAt} sub={sale.saleNumber} />
      <SectionTitle text={t({ th: "รายการ", en: "Items" })} />
      <Group>
        {sale.lines.map((l, i) => (
          <Row
            key={`${i}-${l.description}`}
            label={l.description}
            sub={t(lineSub(l))}
            // The line's own amount; its discountSatang is a share of the ส่วนลด row below.
            value={formatBaht(l.unitPriceSatang * l.quantity)}
          />
        ))}
        {sale.discountTotalSatang > 0 && (
          <Row
            label={t({ th: "ส่วนลด", en: "Discount" })}
            value={`−${formatBaht(sale.discountTotalSatang)}`}
          />
        )}
        <Row
          label={t({ th: "รวมทั้งสิ้น", en: "Total" })}
          value={formatBaht(sale.grandTotalSatang)}
          bold
          last
        />
      </Group>
      {(paid || sale.mileageKm !== null) && (
        <>
          <SectionTitle text={t({ th: "การชำระเงิน", en: "Payment" })} />
          <Group>
            {paid && (
              <Row
                label={t({ th: "ชำระโดย", en: "Paid by" })}
                value={t(paid)}
                last={sale.mileageKm === null}
              />
            )}
            {sale.mileageKm !== null && (
              <Row
                label={t({ th: "เลขไมล์", en: "Mileage" })}
                value={`${sale.mileageKm.toLocaleString("en-US")} ${t({ th: "กม.", en: "km" })}`}
                last
              />
            )}
          </Group>
        </>
      )}
      {/* The paper พิมพ์ซ้ำ / ส่ง makes, drawn off screen (the drawing shows the details, not the paper). */}
      <View style={styles.offscreen} pointerEvents="none" aria-hidden>
        <BillDoc
          doc={reprintBill(sale, page.detail!.customer, { shop: pos.data.shop, lang })}
          ref={node}
        />
      </View>
    </View>
  );
}

/** The visit's date, and under it the bill number (or ประวัติเก่า). */
function VisitTitle({ at, sub }: { at: number; sub: string | null }) {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <>
      <Text
        style={[TYPE.largeTitle, styles.title, { color: theme.text }]}
        accessibilityRole="header"
      >
        {t(longDate(at))}
      </Text>
      {sub && <Text style={[TYPE.subhead, styles.sub, { color: theme.textMuted }]}>{sub}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  retry: { flexDirection: "row", alignItems: "center", gap: SPACE.s, marginTop: SPACE.l },
  title: { marginTop: SPACE.s, marginHorizontal: 2 },
  sub: { marginHorizontal: 2 },
  gone: { marginTop: SPACE.xxl, textAlign: "center" },
  /** Side by side; one under the other on a phone too narrow for both labels. */
  saves: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.xxl },
  half: { flexGrow: 1, flexBasis: 160 },
  total: {
    marginTop: SPACE.m,
    borderRadius: RADIUS.card,
    borderWidth: OUTLINE,
    minHeight: 60,
    // Its words line up with the list's above.
    paddingHorizontal: SPACE.l - OUTLINE,
    paddingVertical: SPACE.m,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
  },
  totalLabel: { flex: 1 },
  money: { fontVariant: ["tabular-nums"] },
  offscreen: { position: "absolute", left: -10000, top: 0, width: 380 },
});

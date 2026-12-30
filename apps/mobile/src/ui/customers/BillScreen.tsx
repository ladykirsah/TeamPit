import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { reprintBill } from "@/lib/billReprint";
import { carPath, lineSub, longDate, oldVisitRows, payWord } from "@/lib/customerPage";
import { formatBaht } from "@/lib/money";
import { useLang, useTheme } from "../AppProviders";
import { Group, Row, SectionTitle, SmallButton } from "../orders/parts";
import { BillDoc } from "../pos/BillDoc";
import { usePos } from "../pos/PosSessionProvider";
import { shareDoc } from "../pos/saveDoc";
import { useScreenChrome } from "../ScreenChrome";
import { SPACE, TYPE } from "../theme";
import { useCarPage } from "./useCarPage";

/**
 * หน้าบิล (canvas v151): one visit's items with brand, price × quantity and total; พิมพ์ซ้ำ / ส่ง.
 * A visit from the old history has no bill: its date and every line, nothing to reprint or send.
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
    const rows = oldVisitRows(old.lines);
    return (
      <View>
        <VisitTitle at={old.happenedAt} sub={t({ th: "ประวัติเก่า", en: "Old record" })} />
        <SectionTitle text={t({ th: "รายการ", en: "Items" })} />
        <Group>
          {rows.map((r, i) => (
            <Row key={`${i}-${r.label}`} {...r} last={i === rows.length - 1} />
          ))}
        </Group>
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
          doc={reprintBill(sale, page.detail!.customer, { shopName: pos.data.shopName, lang })}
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
  offscreen: { position: "absolute", left: -10000, top: 0, width: 380 },
});

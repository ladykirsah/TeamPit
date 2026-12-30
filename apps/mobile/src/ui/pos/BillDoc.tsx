import { APP_FONT_STYLE } from "@/ui/appFont";
import type { ComponentRef, Ref } from "react";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { shopWords, type BillShop } from "@/lib/billShop";
import { API_BASE } from "@/lib/config";
import { formatBaht } from "@/lib/money";
import type { OldVisitPaper } from "@/lib/billReprint";
import { billPaperText, discountOf, lineTotal, subtotal, type BillState } from "@/lib/posBill";
import { billDate } from "@/lib/scanSale";
import { PaperImage } from "./PaperImage";
import { useCarWords } from "./useCarWords";
import type { PrintSettings } from "./usePosSession";

export interface DocView {
  kind: "bill" | "quote";
  /** The bill or QT number; null before it is issued. */
  number: string | null;
  at: number;
  bill: BillState;
  print: PrintSettings;
  shop: BillShop;
  paymentMethod: "cash" | "promptpay" | null;
  receivedBy: string;
}

const WORDS = {
  th: {
    bill: "บิลเงินสด",
    oldBill: "บิล",
    invoice: "ใบแจ้งหนี้",
    quote: "ใบเสนอราคา",
    number: "เลขที่",
    noNumber: "ยังไม่ออกเลข",
    subtotal: "รวมย่อย",
    discount: "ส่วนลด",
    total: "รวมทั้งสิ้น",
    estimate: "รวมโดยประมาณ",
    cash: "ชำระเงินสด",
    by: "ผู้รับเงิน",
    promptpay: "ชำระพร้อมเพย์",
    note: "หมายเหตุ",
  },
  en: {
    bill: "Cash bill",
    oldBill: "Bill",
    invoice: "Invoice",
    quote: "Quotation",
    number: "No.",
    noNumber: "Not numbered yet",
    subtotal: "Subtotal",
    discount: "Discount",
    total: "Total",
    estimate: "Estimated total",
    cash: "Paid in cash",
    by: "received by",
    promptpay: "Paid by PromptPay",
    note: "Note",
  },
} as const;

/** The logo's place on the paper: any shape of picture fits in it, never stretched. */
const LOGO = { width: 140, height: 44 };

/** The shop's logo at its own shape. Nothing while it is not there to draw (none set, no internet). */
function Logo({ logoKey, name }: { logoKey: string; name: string }) {
  const uri = `${API_BASE}/img/${logoKey}`;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    let here = true;
    Image.getSize(
      uri,
      (w, h) => {
        if (!here || !w || !h) return;
        const fit = Math.min(LOGO.width / w, LOGO.height / h);
        setSize({ width: w * fit, height: h * fit });
      },
      () => {},
    );
    return () => {
      here = false;
    };
  }, [uri]);
  return size ? <PaperImage uri={uri} {...size} label={name} /> : null;
}

/** The top of every paper: the shop's logo, what the paper is, and the shop's name. */
function Head({ shop, lang, title }: { shop: BillShop; lang: "th" | "en"; title: string }) {
  const { name } = shopWords(shop, lang);
  return (
    <>
      <View style={styles.head}>
        <View>{shop.logoKey ? <Logo logoKey={shop.logoKey} name={name} /> : null}</View>
        <Text style={styles.grey13}>{title}</Text>
      </View>
      <Text style={styles.shop}>{name}</Text>
    </>
  );
}

/** The foot of the paper: QR ติดต่อ with its two lines and the shop's phone (owner, 30 Dec 2026). */
function Contact({ shop, lang }: { shop: BillShop; lang: "th" | "en" }) {
  const { headline, subtitle, phone } = shopWords(shop, lang);
  if (!shop.qrKey && !phone) return null;
  return (
    <>
      <View style={styles.rule} />
      <View style={styles.contact}>
        {shop.qrKey ? (
          <PaperImage
            uri={`${API_BASE}/img/${shop.qrKey}`}
            width={96}
            height={96}
            label={headline}
          />
        ) : null}
        <View style={styles.grow}>
          {shop.qrKey && headline ? <Text style={styles.shop}>{headline}</Text> : null}
          {shop.qrKey && subtitle ? <Text style={styles.grey13}>{subtitle}</Text> : null}
          {phone ? <Text style={styles.shop}>{phone}</Text> : null}
        </View>
      </View>
    </>
  );
}

const plain = (satang: number) => formatBaht(satang).replace("฿", "");

/**
 * The bill or quotation as the customer gets it — always white paper, in the bill's own language,
 * whatever the app's theme. This view is what saving and sending turn into a file.
 */
export function BillDoc({ doc, ref }: { doc: DocView; ref?: Ref<ComponentRef<typeof View>> }) {
  const carWords = useCarWords();
  const w = WORDS[doc.print.lang];
  const b = doc.bill;
  const at = billDate(doc.print.date ?? doc.at, doc.print.lang);
  const sub = subtotal(b.lines);
  const off = discountOf(sub, b.discount);
  const title = doc.kind === "quote" ? w.quote : doc.print.style === "invoice" ? w.invoice : w.bill;
  const customer = b.buyer === "customer";
  const car = [b.plate.trim(), b.province.trim()].filter(Boolean).join(" ");
  const carLine = [car, carWords(b.car).line[doc.print.lang]].filter(Boolean).join(" · ");
  // The name alone: a customer's phone number is not printed (owner, 30 Dec 2026).
  const who = customer ? b.customerName.trim() : b.mechanicName.trim();
  const paid =
    doc.kind === "bill" && doc.paymentMethod
      ? doc.paymentMethod === "cash"
        ? [w.cash, doc.receivedBy ? `${w.by} ${doc.receivedBy}` : ""].filter(Boolean).join(" · ")
        : w.promptpay
      : "";
  return (
    <View ref={ref} style={styles.paper} collapsable={false}>
      <Head shop={doc.shop} lang={doc.print.lang} title={title} />
      <Text style={styles.grey13}>
        {`${w.number} ${doc.number ?? w.noNumber} · ${at.date} · ${at.time}`}
      </Text>
      {customer && carLine ? <Text style={styles.text15}>{carLine}</Text> : null}
      {who ? <Text style={styles.grey15}>{who}</Text> : null}
      <View style={styles.rule} />
      {b.lines.map((l) => (
        <View key={l.key} style={styles.line}>
          <Text style={[styles.text15, styles.grow]}>{billPaperText(l, b.buyer)}</Text>
          <Text style={styles.grey15}>×{l.quantity}</Text>
          <Text style={[styles.text15, styles.amount]}>{plain(lineTotal(l))}</Text>
        </View>
      ))}
      <View style={styles.rule} />
      <View style={styles.line}>
        <Text style={[styles.text15, styles.grow]}>{w.subtotal}</Text>
        <Text style={[styles.text15, styles.amount]}>{plain(sub)}</Text>
      </View>
      {off > 0 && (
        <View style={styles.line}>
          <Text style={[styles.text15, styles.grow]}>{w.discount}</Text>
          <Text style={[styles.text15, styles.amount]}>−{plain(off)}</Text>
        </View>
      )}
      <View style={styles.total}>
        <Text style={styles.totalText}>{doc.kind === "quote" ? w.estimate : w.total}</Text>
        <Text style={styles.totalText}>{formatBaht(sub - off)}</Text>
      </View>
      {paid ? <Text style={styles.grey13}>{paid}</Text> : null}
      {b.note.trim() ? <Text style={styles.grey13}>{`${w.note} — ${b.note.trim()}`}</Text> : null}
      <Contact shop={doc.shop} lang={doc.print.lang} />
    </View>
  );
}

/**
 * An old visit's bill, on the same paper. The old files kept no bill number, time or payment, so the
 * paper names none; a line or a total without a price stays empty.
 */
export function OldBillDoc(props: {
  paper: OldVisitPaper;
  at: number;
  car: { plate: string; province: string; model: string };
  /** The name alone, as on every bill. */
  who: string;
  shop: BillShop;
  lang: "th" | "en";
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  const carWords = useCarWords();
  const { paper, car, lang } = props;
  const w = WORDS[lang];
  const plate = [car.plate.trim(), car.province.trim()].filter(Boolean).join(" ");
  const carLine = [plate, carWords(car.model).line[lang]].filter(Boolean).join(" · ");
  return (
    <View ref={props.ref} style={styles.paper} collapsable={false}>
      <Head shop={props.shop} lang={lang} title={w.oldBill} />
      <Text style={styles.grey13}>{billDate(props.at, lang).date}</Text>
      {carLine ? <Text style={styles.text15}>{carLine}</Text> : null}
      {props.who ? <Text style={styles.grey15}>{props.who}</Text> : null}
      <View style={styles.rule} />
      {paper.lines.map((l, i) => (
        <View key={`${i}-${l.name}`} style={styles.line}>
          <View style={styles.grow}>
            <Text style={styles.text15}>{l.name}</Text>
            {l.code ? <Text style={styles.grey13}>{l.code}</Text> : null}
          </View>
          {l.amount ? <Text style={styles.grey15}>{l.amount}</Text> : null}
          {l.priceSatang === null ? null : (
            <Text style={[styles.text15, styles.amount]}>{plain(l.priceSatang)}</Text>
          )}
        </View>
      ))}
      {paper.totalSatang === null ? null : (
        <>
          <View style={styles.rule} />
          <View style={styles.total}>
            <Text style={styles.totalText}>{w.total}</Text>
            <Text style={styles.totalText}>{formatBaht(paper.totalSatang)}</Text>
          </View>
        </>
      )}
      <Contact shop={props.shop} lang={lang} />
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 16,
    gap: 6,
  },
  head: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  contact: { flexDirection: "row", alignItems: "center", gap: 12 },
  shop: { ...APP_FONT_STYLE, fontSize: 17, lineHeight: 24, fontWeight: "700", color: "#000000" },
  grey13: { ...APP_FONT_STYLE, fontSize: 13, lineHeight: 19, color: "#8A8A8E" },
  text15: { ...APP_FONT_STYLE, fontSize: 15, lineHeight: 22, color: "#000000" },
  grey15: { ...APP_FONT_STYLE, fontSize: 15, lineHeight: 22, color: "#8A8A8E" },
  rule: { height: 1, backgroundColor: "#E5E5EA", marginVertical: 6 },
  line: { flexDirection: "row", gap: 8 },
  grow: { flex: 1 },
  // No tabular-nums: the saved picture draws them at their plain width, off the right edge.
  amount: { width: 72, textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "space-between" },
  totalText: {
    ...APP_FONT_STYLE,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "700",
    color: "#000000",
  },
});

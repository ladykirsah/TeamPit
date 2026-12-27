import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { API_BASE } from "@/lib/config";
import {
  stockMoves,
  formFrom,
  validateForm,
  type ProductDetail,
  type ProductForm,
} from "@/lib/productEdit";
import type { ProductRow } from "@/lib/productList";
import { shownPrices } from "@/lib/productPage";
import { partlySaved, productSaver, saveProblem } from "@/lib/productSave";
import { fetchProductDetail, saveProduct } from "@/lib/productsApi";
import { stockSaver, type StockSaver } from "@/lib/stockSave";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { BigButton } from "../BigButton";
import { Group } from "../orders/parts";
import { Sheet } from "../orders/Sheet";
import { FieldError } from "../pos/fields";
import { SPACE, TYPE } from "../theme";
import { InputRow, Line, Photo, SmallHeading, Stepper } from "./parts";
import { stockCalls } from "./saveCalls";
import { SizeStockSheet } from "./SizeStockSheet";
import type { ProductList } from "./useProductList";

const PRICES = [
  { key: "den", label: { th: "เด่นแอร์", en: "Den Air" } },
  { key: "mechanic", label: { th: "ช่าง", en: "Mechanic" } },
  { key: "airplus", label: { th: "AirPlus", en: "AirPlus" } },
  { key: "shopee", label: { th: "Shopee", en: "Shopee" } },
] as const;

/**
 * สต็อกและราคา (canvas v194): count the two stock numbers and fix the four prices without opening the
 * product. Sell prices are the owner's; anyone else sees them as plain values.
 */
export function StockPriceSheet({ list, row }: { list: ProductList; row: ProductRow }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  /** What each part of บันทึก has already done, so tapping it again repeats nothing. */
  const savers = useRef<{
    product: ReturnType<typeof productSaver>;
    stock: StockSaver | null;
  } | null>(null);
  const close = () => list.setStockFor(null);

  useEffect(() => {
    let live = true;
    fetchProductDetail(fetch, API_BASE, token, row.id)
      .then((d) => {
        if (!live) return;
        if (!d) return setFailed(true);
        setDetail(d);
        setForm(formFrom(d));
        savers.current = {
          product: productSaver(
            {
              save: (body) => saveProduct(fetch, API_BASE, token, body),
              reload: () => fetchProductDetail(fetch, API_BASE, token, row.id),
            },
            d,
            list.rights,
          ),
          stock: d.variantId
            ? stockSaver({
                calls: stockCalls(token, row.id, d.variantId),
                before: d,
                plan: (before, typed) => stockMoves(d, typed, before),
              })
            : null,
        };
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [token, row.id]);

  const errors = form ? validateForm(form) : {};
  const save = async () => {
    if (!detail || !form || busy || Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      // This form only moves the prices and the stock, so the rest of the product goes back as it was.
      const stored = formFrom(detail);
      if (list.rights.prices && PRICES.some((p) => form[p.key] !== stored[p.key])) {
        await savers.current!.product(form);
      }
      const refused = (await savers.current!.stock?.save(form)) ?? [];
      close();
      await list.load();
      list.showToast(
        refused.length ? partlySaved(refused).title : { th: "บันทึกแล้ว", en: "Saved" },
        refused.length ? partlySaved(refused).detail : undefined,
      );
    } catch (e) {
      list.showToast({ th: "บันทึกไม่สำเร็จ", en: "Not saved" }, saveProblem(e));
    } finally {
      setBusy(false);
    }
  };

  const prices = shownPrices(PRICES, list.rights.seesOnlinePrices);
  const sized = (row.choiceCount ?? 1) > 1;
  // Sizes keep their own stock and prices: pick the size first (11 Nov 2026).
  if (detail && (detail.choices?.length ?? 0) > 0) {
    return <SizeStockSheet list={list} row={row} detail={detail} />;
  }

  return (
    <Sheet
      title={
        // A product with sizes asks for the size first, so it says so while it loads.
        sized
          ? t({ th: "เลือกขนาด", en: "Pick a size" })
          : t({ th: "สต็อกและราคา", en: "Stock & prices" })
      }
      onClose={close}
    >
      {sized ? null : (
        <View style={styles.head}>
          <Photo imageKey={row.imageKey} size={48} radius={10} />
          <Text style={[TYPE.headline, styles.grow, { color: theme.text }]} numberOfLines={2}>
            {row.name}
          </Text>
        </View>
      )}
      {!form ? (
        failed ? (
          <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
            {t({
              th: "โหลดสินค้านี้ไม่ได้ ลองอีกครั้ง",
              en: "This product did not load. Try again",
            })}
          </Text>
        ) : (
          <ActivityIndicator color={theme.textMuted} />
        )
      ) : (
        <>
          <Group>
            <Line
              label={t({ th: "ขายได้", en: "For sale" })}
              right={
                <Stepper
                  value={form.sellable}
                  label={t({ th: "ขายได้", en: "For sale" })}
                  onChange={(n) => setForm({ ...form, sellable: n })}
                />
              }
            />
            <Line
              label={t({ th: "งานนอก", en: "Out on jobs" })}
              last
              right={
                <Stepper
                  value={form.held}
                  label={t({ th: "งานนอก", en: "Out on jobs" })}
                  onChange={(n) => setForm({ ...form, held: n })}
                />
              }
            />
          </Group>
          <SmallHeading text={t({ th: "ราคา", en: "Prices" })} />
          <Group>
            {prices.map((p, i) => (
              <View key={p.key}>
                <InputRow
                  label={t(p.label)}
                  value={form[p.key]}
                  unit={t({ th: "บาท", en: "THB" })}
                  placeholder="—"
                  keyboardType="decimal-pad"
                  editable={list.rights.prices}
                  onChange={(v) => setForm({ ...form, [p.key]: v })}
                  last={i === prices.length - 1}
                />
                {errors[p.key] ? <FieldError text={t(errors[p.key]!)} /> : null}
              </View>
            ))}
          </Group>
          <BigButton label={t({ th: "บันทึก", en: "Save" })} onPress={() => void save()} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  grow: { flex: 1, minWidth: 0 },
});

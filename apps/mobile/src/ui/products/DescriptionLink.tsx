import type { Phrase } from "@l-shopee/shared/lang";
import { StyleSheet, Switch, Text, View, type StyleProp, type TextStyle } from "react-native";
import type { ProductDetail } from "@/lib/productEdit";
import { descriptionParts, typeTermsPart, typeTextOf } from "@/lib/productPage";
import { useLang, useTheme } from "../AppProviders";
import { SPACE, TYPE } from "../theme";
import type { ProductFormState } from "./useProductEdit";

/**
 * รายละเอียดสินค้า › ลิงก์อัตโนมัติ (owner, 7 Dec 2026: "auto link, manual edit"; "move the auto button
 * to be in the same line and headline on the right"). On: the picked type's คำอธิบาย from
 * ตั้งค่าอะไหล่ › เกี่ยวกับสินค้าประเภทนี้ goes under the product's own text on AirPlus and follows every
 * change made there. Off: the own text alone. The switch sits at the right of รายละเอียด's heading.
 */
export function AutoLinkSwitch({ edit }: { edit: ProductFormState }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const label = t({ th: "ลิงก์อัตโนมัติ", en: "Auto link" });
  return (
    <View style={styles.toggle}>
      <Text style={[TYPE.subhead, { color: theme.textMuted }]}>{label}</Text>
      <Switch
        value={edit.form!.descLinked}
        onValueChange={(descLinked) => edit.set({ descLinked })}
        trackColor={{ true: theme.success, false: theme.border }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: "#FFFFFF" } as object)}
        accessibilityLabel={label}
      />
    </View>
  );
}

/** Under the รายละเอียด box while ลิงก์อัตโนมัติ is on: the type's text, grey and read only. */
export function LinkedTypeNote({ edit }: { edit: ProductFormState }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const f = edit.form!;
  if (!f.descLinked) return null;
  const text = typeTextOf(edit.attrs?.types, f.type);
  const note: Phrase = !f.type
    ? { th: "เลือกชื่ออะไหล่ก่อน", en: "Pick the part name first" }
    : {
        th: "ประเภทนี้ยังไม่มีข้อความ · ใส่ได้ที่ ตั้งค่าอะไหล่",
        en: "This type has no text yet · add it in Part setup",
      };
  return (
    <Text style={[TYPE.subhead, styles.linked, { color: theme.textMuted }]}>{text ?? t(note)}</Text>
  );
}

/** รายละเอียด on the product page: the own text, the linked type's text, the type's เงื่อนไข; none → "—". */
export function DescriptionView({
  product: p,
  textStyle,
}: {
  product: ProductDetail["product"];
  textStyle?: StyleProp<TextStyle>;
}) {
  const { theme } = useTheme();
  const parts = descriptionParts(
    p.description,
    p.typeDescription,
    p.typeNameTh ?? p.typeName,
    p.descriptionLinked !== 0,
  );
  const terms = typeTermsPart(p.typeTerms, p.typeNameTh ?? p.typeName);
  return (
    <View style={styles.view}>
      {parts.own || !(parts.fromType || terms) ? (
        <Text style={[TYPE.body, textStyle, { color: theme.text }]}>{parts.own ?? "—"}</Text>
      ) : null}
      {parts.fromType && parts.typeLabel ? (
        <LinkedTypeText label={parts.typeLabel} text={parts.fromType} />
      ) : null}
      {terms ? <LinkedTypeText label={terms.label} text={terms.text} /> : null}
    </View>
  );
}

/** The type's text on the product page, under the own text, with where it comes from. */
export function LinkedTypeText({ label, text }: { label: Phrase; text: string }) {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <View style={styles.block}>
      <Text style={[TYPE.footnote, { color: theme.textMuted }]}>{t(label)}</Text>
      <Text style={[TYPE.body, { color: theme.textMuted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  linked: { paddingHorizontal: SPACE.xs, paddingTop: SPACE.s },
  toggle: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  block: { gap: SPACE.xs },
  view: { gap: SPACE.m },
});

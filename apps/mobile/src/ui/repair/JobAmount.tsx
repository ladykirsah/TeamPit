import { StyleSheet, Text, View } from "react-native";
import { plateLine } from "@/lib/customerPage";
import { formatBaht } from "@/lib/money";
import type { Job } from "@/lib/repairApi";
import { liveLines } from "@/lib/repairPage";
import { useLang, useTheme } from "../AppProviders";
import { APP_FONT_STYLE } from "../appFont";
import { useCarWords } from "../pos/useCarWords";
import { SPACE, TYPE } from "../theme";

/**
 * The bill's and the payment's heading. To pay: the total, large, over the car and how many items.
 * Paid: the full plate is the big line and no price shows (owner, 30 Dec 2026: "the number may make
 * customer like losing, and this page is not payment").
 */
export function JobAmount({ job }: { job: Job }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const carWords = useCarWords();
  const paid = job.status === "paid";
  const count = liveLines(job.lines).length;
  const items = t({ th: `${count} รายการ`, en: count === 1 ? "1 item" : `${count} items` });
  const plate = plateLine(job.licensePlate, job.plateProvince);
  const car = t(carWords(job.vehicle).line);
  return (
    <View style={styles.amount}>
      <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
        {paid ? t({ th: "ชำระเงินแล้ว", en: "Paid" }) : t({ th: "ยอดที่ต้องชำระ", en: "To pay" })}
      </Text>
      <Text style={[paid ? styles.plate : styles.big, { color: theme.text }]}>
        {paid ? plate : formatBaht(job.totalSatang)}
      </Text>
      <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
        {[paid ? car : plate, items].filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: { alignItems: "center", gap: 2, paddingVertical: SPACE.s },
  big: { ...APP_FONT_STYLE, fontSize: 44, lineHeight: 52, fontWeight: "700" },
  plate: {
    ...APP_FONT_STYLE,
    fontSize: 26,
    lineHeight: 38,
    fontWeight: "700",
    textAlign: "center",
  },
});

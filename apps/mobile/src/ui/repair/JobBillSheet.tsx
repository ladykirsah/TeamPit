import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { phonesOf, plateLine } from "@/lib/customerPage";
import type { CarDetail } from "@/lib/customersApi";
import { formatBaht } from "@/lib/money";
import type { Job } from "@/lib/repairApi";
import { jobBill, liveLines } from "@/lib/repairPage";
import { useLang, useTheme } from "../AppProviders";
import { APP_FONT_STYLE } from "../appFont";
import { BigButton } from "../BigButton";
import { Sheet } from "../orders/Sheet";
import { FieldError } from "../pos/fields";
import { BillDoc } from "../pos/BillDoc";
import { usePos } from "../pos/PosSessionProvider";
import { saveDoc } from "../pos/saveDoc";
import { SPACE, TYPE } from "../theme";

/** The job's total, large, over the car and how many items: the bill's and the payment's heading. */
export function JobAmount({ job }: { job: Job }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const items = liveLines(job.lines).length;
  return (
    <View style={styles.amount}>
      <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
        {job.status === "paid"
          ? t({ th: "ชำระเงินแล้ว", en: "Paid" })
          : t({ th: "ยอดที่ต้องชำระ", en: "To pay" })}
      </Text>
      <Text style={[styles.big, { color: theme.text }]}>{formatBaht(job.totalSatang)}</Text>
      <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
        {plateLine(job.licensePlate, job.plateProvince)} ·{" "}
        {t({ th: `${items} รายการ`, en: `${items} items` })}
      </Text>
    </View>
  );
}

/** บิล: opens when the repair is done; saved as PDF or PNG, then ชำระเงิน goes on to the payment. */
export function JobBillSheet(props: {
  job: Job;
  car: CarDetail | null;
  onPay: () => void;
  onClose: () => void;
}) {
  const { job, car } = props;
  const { t, lang } = useLang();
  const { shopName } = usePos().data;
  const paper = useRef<ComponentRef<typeof View>>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const customer = car?.customer;
  const doc = jobBill(job, customer?.customerName ?? null, phonesOf(customer?.phone ?? null), {
    shopName,
    lang,
  });

  const save = async (kind: "pdf" | "png") => {
    if (saving || !paper.current) return;
    setSaving(true);
    setFailed(false);
    try {
      await saveDoc(kind, paper.current, `${job.jobNumber}.${kind}`);
    } catch {
      setFailed(true);
    }
    setSaving(false);
  };

  return (
    <Sheet
      title={t({ th: "บิล", en: "Bill" })}
      closeLabel={t({ th: "ปิด", en: "Close" })}
      onClose={props.onClose}
      tall
    >
      <JobAmount job={job} />
      <BillDoc doc={doc} ref={paper} />
      {failed && (
        <FieldError text={t({ th: "บันทึกไม่สำเร็จ ลองอีกครั้ง", en: "Not saved · try again" })} />
      )}
      <View style={styles.saves}>
        <View style={styles.half}>
          <BigButton
            label={t({ th: "บันทึก PDF", en: "Save PDF" })}
            kind="grey"
            onPress={() => void save("pdf")}
          />
        </View>
        <View style={styles.half}>
          <BigButton
            label={t({ th: "บันทึก PNG", en: "Save PNG" })}
            kind="grey"
            onPress={() => void save("png")}
          />
        </View>
      </View>
      {job.status === "ready" && (
        <BigButton label={t({ th: "ชำระเงิน", en: "Pay" })} onPress={props.onPay} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amount: { alignItems: "center", gap: 2, paddingVertical: SPACE.s },
  big: { ...APP_FONT_STYLE, fontSize: 44, lineHeight: 52, fontWeight: "700" },
  saves: { flexDirection: "row", gap: SPACE.s },
  half: { flex: 1 },
});

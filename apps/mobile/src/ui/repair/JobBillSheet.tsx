import type { Phrase } from "@l-shopee/shared/lang";
import { useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { phonesOf, plateLine } from "@/lib/customerPage";
import type { CarDetail } from "@/lib/customersApi";
import type { Job } from "@/lib/repairApi";
import { jobBill } from "@/lib/repairPage";
import { useLang } from "../AppProviders";
import { BigButton } from "../BigButton";
import { Sheet } from "../orders/Sheet";
import { FieldError } from "../pos/fields";
import { BillDoc } from "../pos/BillDoc";
import { usePos } from "../pos/PosSessionProvider";
import { docPicture, saveDoc } from "../pos/saveDoc";
import { SPACE } from "../theme";
import { BillQrSheet } from "./BillQrSheet";
import { JobAmount } from "./JobAmount";
import { useBillQr } from "./useBillQr";

/**
 * บิล: opens when the repair is done; saved as PDF or PNG, then ชำระเงิน goes on to the payment. Once
 * paid, ให้ลูกค้าสแกน QR puts it on the shop's bill QR for the customer to save.
 */
export function JobBillSheet(props: {
  job: Job;
  car: CarDetail | null;
  onPay: () => void;
  onClose: () => void;
}) {
  const { job, car } = props;
  const { t, lang } = useLang();
  const { shop } = usePos().data;
  const paper = useRef<ComponentRef<typeof View>>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<Phrase | null>(null);
  const qr = useBillQr();
  const customer = car?.customer;
  const doc = jobBill(job, customer?.customerName ?? null, phonesOf(customer?.phone ?? null), {
    shop,
    lang,
  });

  const run = async (work: (node: ComponentRef<typeof View>) => Promise<void>, why: Phrase) => {
    if (saving || !paper.current) return;
    setSaving(true);
    setFailed(null);
    try {
      await work(paper.current);
    } catch {
      setFailed(why);
    }
    setSaving(false);
  };
  const save = (kind: "pdf" | "png") =>
    run((node) => saveDoc(kind, node, `${job.jobNumber}.${kind}`), {
      th: "บันทึกไม่สำเร็จ ลองอีกครั้ง",
      en: "Not saved · try again",
    });
  const letScan = () =>
    run(
      async (node) =>
        qr.put({
          png: await docPicture(node),
          label: plateLine(job.licensePlate, job.plateProvince),
          lang,
          fileName: `${job.jobNumber}.png`,
        }),
      { th: "ขึ้น QR ไม่สำเร็จ ลองอีกครั้ง", en: "Not on the QR · try again" },
    );

  if (qr.now) return <BillQrSheet job={job} now={qr.now} onClose={qr.close} />;

  return (
    <Sheet
      title={t({ th: "บิล", en: "Bill" })}
      closeLabel={t({ th: "ปิด", en: "Close" })}
      onClose={props.onClose}
      tall
    >
      <JobAmount job={job} />
      <BillDoc doc={doc} ref={paper} />
      {failed && <FieldError text={t(failed)} />}
      {job.status === "paid" && (
        <BigButton
          label={t({ th: "ให้ลูกค้าสแกน QR", en: "Let the customer scan" })}
          onPress={() => void letScan()}
        />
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
      {job.status === "ready" && (
        <BigButton label={t({ th: "ชำระเงิน", en: "Pay" })} onPress={props.onPay} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  saves: { flexDirection: "row", gap: SPACE.s },
  half: { flex: 1 },
});

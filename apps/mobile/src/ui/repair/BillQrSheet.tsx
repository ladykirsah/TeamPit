import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BILL_QR_URL, minutesLeft, type BillQrState } from "@/lib/billQrApi";
import { linkQr } from "@/lib/qr";
import type { Job } from "@/lib/repairApi";
import { useLang, useTheme } from "../AppProviders";
import { BigButton } from "../BigButton";
import { LineIcon } from "../LineIcon";
import { ICON } from "../orders/icons";
import { Sheet } from "../orders/Sheet";
import { QrView } from "../scan/QrView";
import { SPACE, TYPE } from "../theme";
import { JobAmount } from "./JobAmount";

/** Counts down between two answers of the server. */
function useCountdown(secondsLeft: number): number {
  const [left, setLeft] = useState(secondsLeft);
  useEffect(() => {
    const end = Date.now() + secondsLeft * 1000;
    setLeft(secondsLeft);
    const timer = setInterval(() => setLeft((end - Date.now()) / 1000), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);
  return left;
}

/**
 * ให้ลูกค้าสแกน QR (drawn and approved 30 Dec 2026): the shop's one bill QR, then ลูกค้าเปิดบิลแล้ว.
 * While another bill is on it, whose that is; this one goes on by itself after it.
 */
export function BillQrSheet(props: { job: Job; now: BillQrState; onClose: () => void }) {
  const { job, now, onClose } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <Sheet
      title={t({ th: "ให้ลูกค้าสแกน QR", en: "Customer scans" })}
      closeLabel={t({ th: "ปิด", en: "Close" })}
      onClose={onClose}
      tall
    >
      <JobAmount job={job} />
      {now.state === "live" && <OnQr secondsLeft={now.secondsLeft} />}
      {now.state === "waiting" && (
        <View style={styles.middle}>
          <Text style={[TYPE.title2, styles.centre, { color: theme.text }]}>
            {t({ th: "QR ใช้กับบิลอื่นอยู่", en: "The QR has another bill" })}
          </Text>
          <Text style={[TYPE.body, styles.centre, { color: theme.textMuted }]}>{now.other}</Text>
          <Text style={[TYPE.subhead, styles.centre, { color: theme.textMuted }]}>
            {t({
              th: "บิลนี้จะขึ้นเองเมื่อ QR ว่าง",
              en: "This bill goes on by itself when the QR is free",
            })}
          </Text>
        </View>
      )}
      {now.state === "opened" && (
        <>
          <View style={styles.middle}>
            <View style={[styles.done, { backgroundColor: theme.success }]}>
              <LineIcon d={ICON.check} color="#FFFFFF" size={44} strokeWidth={2.6} />
            </View>
            <Text style={[TYPE.title2, styles.centre, { color: theme.text }]}>
              {t({ th: "ลูกค้าเปิดบิลแล้ว", en: "The customer has the bill" })}
            </Text>
            <Text style={[TYPE.subhead, styles.centre, { color: theme.textMuted }]}>
              {t({ th: "QR ว่างแล้ว พร้อมใช้กับบิลถัดไป", en: "The QR is free for the next bill" })}
            </Text>
          </View>
          <BigButton label={t({ th: "เสร็จ", en: "Done" })} onPress={onClose} />
        </>
      )}
    </Sheet>
  );
}

function OnQr({ secondsLeft }: { secondsLeft: number }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const grid = useMemo(() => linkQr(BILL_QR_URL), []);
  const left = minutesLeft(useCountdown(secondsLeft));
  return (
    <>
      <View style={styles.qr}>
        <QrView grid={grid} size={240} label={t({ th: "QR รับบิล", en: "Bill QR" })} />
      </View>
      <Text style={[TYPE.body, styles.centre, { color: theme.text }]}>
        {t({
          th: "สแกนที่นี่ หรือที่ป้ายหน้าเคาน์เตอร์",
          en: "Scan here, or the card at the counter",
        })}
      </Text>
      <Text style={[TYPE.subhead, styles.centre, { color: theme.textMuted }]}>
        {t({ th: `เปิดได้อีก ${left} นาที`, en: `Opens for ${left} more` })}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  qr: { alignSelf: "center", padding: 10, borderRadius: 12, backgroundColor: "#FFFFFF" },
  centre: { textAlign: "center" },
  middle: { alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.xxxl },
  done: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" },
});

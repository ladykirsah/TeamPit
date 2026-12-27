import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { formatBaht } from "@/lib/money";
import { billPayment, paymentToSend } from "@/lib/posQueue";
import { payQr } from "@/lib/qr";
import { payJob, type Job } from "@/lib/repairApi";
import { recordPayment } from "@/lib/scanApi";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { BigButton } from "../BigButton";
import { Group } from "../orders/parts";
import { Sheet } from "../orders/Sheet";
import { ChoiceRow, FieldError } from "../pos/fields";
import { usePos } from "../pos/PosSessionProvider";
import { QrView } from "../scan/QrView";
import { Segmented } from "../Segmented";
import { TYPE } from "../theme";
import { JobAmount } from "./JobBillSheet";
import type { JobPage } from "./useJob";
import { useSheetSave } from "./useSheetSave";

type Method = "cash" | "promptpay";

/** ชำระเงิน: cash, or a PromptPay QR for the exact total with the account's name under it. */
export function JobPaySheet(props: { page: JobPage; job: Job; onClose: () => void }) {
  const { page, job, onClose } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  const auth = useAuth();
  const router = useRouter();
  const { accounts } = usePos().data;
  const [method, setMethod] = useState<Method>("cash");
  const [accountId, setAccountId] = useState<string | null>(null);
  const { why, run } = useSheetSave(onClose);
  const total = job.totalSatang;
  const account =
    accounts.find((a) => a.id === accountId) ??
    accounts.find((a) => a.isDefault) ??
    accounts[0] ??
    null;
  const grid = account ? payQr(account.promptpayId, total) : null;

  const pay = () =>
    run(
      page.save(async (f, base, token, id) => {
        const paid = await payJob(f, base, token, id, method);
        const payment = billPayment(method, account, total, job.jobNumber);
        // The bill is saved; a money record that did not follow is said, never silent.
        if (payment && paid.saleId && total > 0) {
          recordPayment(f, base, token, paymentToSend(payment, paid.saleId)).catch(() =>
            page.showToast({
              th: "ไม่ได้บันทึกในหน้าการชำระเงิน",
              en: "Not listed on the Payment page",
            }),
          );
        }
        return paid;
      }, true),
    );

  const noAccount = method === "promptpay" && !account;
  const mayAddAccount = auth.status === "signed-in" && auth.staff.role !== "mechanic";
  return (
    <Sheet title={t({ th: "ชำระเงิน", en: "Payment" })} onClose={onClose} tall>
      <JobAmount job={job} />
      <Segmented<Method>
        label={t({ th: "จ่ายด้วย", en: "Pay by" })}
        options={[
          { value: "cash", label: t({ th: "เงินสด", en: "Cash" }) },
          { value: "promptpay", label: t({ th: "พร้อมเพย์ (QR)", en: "PromptPay (QR)" }) },
        ]}
        value={method}
        onChange={setMethod}
      />
      {method === "promptpay" && account && (
        <>
          {accounts.length > 1 && (
            <Group>
              <ChoiceRow
                label={t({ th: "รับเข้าบัญชี", en: "Into" })}
                value={account.label}
                onPress={() => {
                  const next = accounts[(accounts.indexOf(account) + 1) % accounts.length];
                  if (next) setAccountId(next.id);
                }}
                last
              />
            </Group>
          )}
          {grid && (
            <View style={styles.qr}>
              <QrView
                grid={grid}
                size={180}
                label={t({
                  th: `QR พร้อมเพย์ ${formatBaht(total)}`,
                  en: `PromptPay QR ${formatBaht(total)}`,
                })}
              />
            </View>
          )}
          <View style={styles.owner}>
            <Text style={[TYPE.body, { color: theme.text }]}>
              {account.accountName ?? t({ th: "ยังไม่ได้ใส่ชื่อบัญชี", en: "No account name yet" })}
            </Text>
            <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
              {t({ th: "พร้อมเพย์", en: "PromptPay" })} {account.promptpayId}
            </Text>
          </View>
        </>
      )}
      {noAccount && (
        <Group>
          {mayAddAccount ? (
            <ChoiceRow
              label={t({ th: "เพิ่มบัญชีพร้อมเพย์", en: "Add a PromptPay account" })}
              action
              onPress={() => router.push("/settings/shop" as never)}
              last
            />
          ) : (
            <FieldError
              text={t({
                th: "ร้านยังไม่มีบัญชีพร้อมเพย์",
                en: "The shop has no PromptPay account",
              })}
            />
          )}
        </Group>
      )}
      {why && <FieldError text={t(why)} />}
      {!noAccount && (
        <BigButton
          label={
            method === "cash"
              ? t({ th: "รับเงินแล้ว", en: "Paid" })
              : t({ th: "ตรวจสอบการชำระเงิน", en: "Payment checked" })
          }
          onPress={() => void pay()}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  qr: { alignSelf: "center", padding: 10, borderRadius: 12, backgroundColor: "#FFFFFF" },
  owner: { alignItems: "center" },
});

import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { API_BASE } from "@/lib/config";
import { fetchCarList } from "@/lib/customersApi";
import { customerSummary, fetchCustomer, onlyCarProvince } from "@/lib/posApi";
import { openJob } from "@/lib/repairApi";
import {
  carFound,
  emptyOpenForm,
  jobTrouble,
  openBody,
  openProblems,
  withFullPlate,
  withPlate,
  type OpenForm,
} from "@/lib/repairPage";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { Group, SectionTitle } from "../orders/parts";
import { ChoiceRow, FieldRow } from "../pos/fields";
import { CarSheet } from "../pos/PickSheets";
import { useCarWords } from "../pos/useCarWords";
import { FormPage } from "../products/FormPage";
import { SPACE, TYPE } from "../theme";
import { MechanicsSheet } from "./JobSheets";
import { useStaffNames } from "./useStaffNames";

const TOAST_MS = 2600;

/** เปิดงาน: the car, what is wrong, and who works on it. A known plate fills its province, car and phone. */
export function OpenJobScreen() {
  const auth = useAuth();
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useLang();
  const carWords = useCarWords();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [form, setForm] = useState<OpenForm>(() =>
    // The mechanic who opens a job is on it; anyone else picks.
    emptyOpenForm(
      auth.status === "signed-in" && auth.staff.role === "mechanic" ? [auth.staff.userId] : [],
    ),
  );
  const [tried, setTried] = useState(false);
  const [sheet, setSheet] = useState<"car" | "mechanics" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const names = useStaffNames();
  const busy = useRef(false);
  const problems = tried ? openProblems(form) : {};
  const put = (next: Partial<OpenForm>) => setForm((f) => ({ ...f, ...next }));

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/jobs" as never));

  const lookUp = async () => {
    const { plate, province: typed } = withFullPlate(form);
    if (!plate.trim()) return;
    setForm((f) => (f.plate === form.plate ? withFullPlate(f) : f));
    try {
      const province =
        typed.trim() ||
        onlyCarProvince(await fetchCarList(fetch, API_BASE, token, plate.trim()), plate);
      if (!province) return;
      const car = customerSummary(await fetchCustomer(fetch, API_BASE, token, plate, province));
      if (car.known)
        setForm((f) => carFound(f, plate, { province, car: car.car, phones: car.phones }));
    } catch {
      // Only a help with typing: without it the boxes are filled by hand.
    }
  };

  const save = async () => {
    setTried(true);
    if (busy.current || Object.keys(openProblems(form)).length > 0) return;
    busy.current = true;
    try {
      const job = await openJob(fetch, API_BASE, token, openBody(form));
      router.replace(`/jobs/${encodeURIComponent(job.id)}` as never);
    } catch (e) {
      setToast(t(jobTrouble(e)));
      setTimeout(() => setToast(null), TOAST_MS);
      busy.current = false;
    }
  };

  const error = (p?: { th: string; en: string }) => (p ? t(p) : null);
  const picked = (names.people ?? []).filter((p) => form.mechanics.includes(p.id));
  return (
    <FormPage
      title={t({ th: "เปิดงาน", en: "Open a job" })}
      back={t({ th: "งานซ่อม", en: "Repair jobs" })}
      deskLayout="column"
      onCancel={leave}
      save={{ label: t({ th: "เปิดงาน", en: "Open job" }), onPress: () => void save() }}
      toast={
        toast ? { title: t({ th: "เปิดงานไม่สำเร็จ", en: "Not opened" }), detail: toast } : null
      }
    >
      <SectionTitle text={t({ th: "รถ", en: "Car" })} />
      <Group>
        <FieldRow
          label={t({ th: "ทะเบียน", en: "Plate" })}
          value={form.plate}
          placeholder={t({ th: "เช่น 1กก 1234", en: "e.g. 1กก 1234" })}
          onChange={(plate) => setForm((f) => withPlate(f, plate))}
          onBlur={() => void lookUp()}
          error={error(problems.plate)}
        />
        <FieldRow
          label={t({ th: "จังหวัด", en: "Province" })}
          value={form.province}
          placeholder={t({ th: "บนป้ายทะเบียน", en: "On the plate" })}
          onChange={(province) => put({ province })}
          onBlur={() => void lookUp()}
          error={error(problems.province)}
        />
        <ChoiceRow
          label={t({ th: "รถ", en: "Car" })}
          value={
            t(carWords(form.car).line) ||
            t({ th: "เลือกยี่ห้อ · รุ่น · ปี", en: "Brand · model · year" })
          }
          onPress={() => setSheet("car")}
        />
        <FieldRow
          label={t({ th: "เลขไมล์", en: "Mileage" })}
          value={form.mileage}
          placeholder={t({ th: "เช่น 152,300 km", en: "e.g. 152,300 km" })}
          keyboardType="number-pad"
          onChange={(mileage) => put({ mileage })}
          error={error(problems.mileage)}
          last
        />
      </Group>
      <SectionTitle text={t({ th: "ลูกค้า", en: "Customer" })} />
      <Group>
        <FieldRow
          label={t({ th: "เบอร์โทร", en: "Phone" })}
          value={form.phone}
          placeholder={t({ th: "ไม่บังคับ", en: "Optional" })}
          keyboardType="phone-pad"
          onChange={(phone) => put({ phone })}
          last
        />
      </Group>
      <SectionTitle text={t({ th: "อาการ", en: "Problem" })} />
      <Group>
        <TextInput
          multiline
          value={form.problem}
          maxLength={500}
          onChangeText={(problem) => put({ problem })}
          placeholder={t({ th: "เช่น แอร์ไม่เย็น", en: "e.g. the air con is not cold" })}
          placeholderTextColor={theme.textFaint}
          accessibilityLabel={t({ th: "อาการ", en: "Problem" })}
          style={[TYPE.body, styles.problem, { color: theme.text }]}
        />
      </Group>
      <SectionTitle text={t({ th: "ช่าง", en: "Mechanic" })} />
      <Group>
        <ChoiceRow
          label={t({ th: "ช่างที่ทำ", en: "Who works on it" })}
          value={picked.map((p) => p.name).join(", ") || t({ th: "ไม่บังคับ", en: "Optional" })}
          onPress={() => setSheet("mechanics")}
          last
        />
      </Group>
      {sheet === "car" && (
        <CarSheet onPick={(car) => put({ car })} onClose={() => setSheet(null)} />
      )}
      {sheet === "mechanics" && (
        <MechanicsSheet
          names={names}
          picked={form.mechanics}
          onSave={(mechanics) => {
            put({ mechanics });
            return Promise.resolve("saved");
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </FormPage>
  );
}

const styles = StyleSheet.create({
  problem: { padding: SPACE.l, minHeight: 96, outlineStyle: "none" } as never,
});

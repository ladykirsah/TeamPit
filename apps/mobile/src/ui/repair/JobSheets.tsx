import type { JobStatus } from "@l-shopee/core";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, TextInput } from "react-native";
import { plateLine } from "@/lib/customerPage";
import {
  addPhoto,
  cancelJob,
  jobPhotoPath,
  moveJob,
  removePhoto,
  setWarranty,
  type Job,
} from "@/lib/repairApi";
import { STATUS_LABEL, backSteps, warrantyInput } from "@/lib/repairPage";
import { Retry } from "../affiliate/parts";
import { useLang, useTheme } from "../AppProviders";
import { BigButton } from "../BigButton";
import { Group } from "../orders/parts";
import { PrivateImage } from "../orders/PrivateImage";
import { Sheet } from "../orders/Sheet";
import { FieldError, FieldRow } from "../pos/fields";
import { SwitchRow } from "../products/parts";
import { pickPhoto } from "../products/pickPhoto";
import { Segmented } from "../Segmented";
import { RADIUS, SPACE, TYPE } from "../theme";
import { PickRows, RemoveLink, SheetLabel } from "./parts";
import type { JobPage, Outcome } from "./useJob";
import { useSheetSave } from "./useSheetSave";
import type { StaffNames } from "./useStaffNames";

interface JobSheetProps {
  page: JobPage;
  job: Job;
  onClose: () => void;
}

/** ช่าง: one or several people. */
export function MechanicsSheet(props: {
  names: StaffNames;
  picked: readonly string[];
  /** On the job already, though maybe no longer in the shop's list. */
  onJob?: readonly { userId: string; name: string }[];
  onSave: (ids: string[]) => Promise<Outcome>;
  onClose: () => void;
}) {
  const { t } = useLang();
  const { theme } = useTheme();
  const [ids, setIds] = useState<string[]>([...props.picked]);
  const { why, run } = useSheetSave(props.onClose);
  const { people, failed, load } = props.names;
  const gone = (props.onJob ?? []).filter((m) => !people?.some((p) => p.id === m.userId));
  const rows = [
    ...(people ?? []).map((p) => ({ key: p.id, label: p.name })),
    ...gone.map((m) => ({ key: m.userId, label: m.name })),
  ];
  const toggle = (id: string) =>
    setIds((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  return (
    <Sheet
      title={t({ th: "ช่าง", en: "Mechanics" })}
      onClose={props.onClose}
      onDone={() => void run(props.onSave(ids))}
    >
      {people ? (
        <Group>
          <PickRows rows={rows} picked={ids} onPick={toggle} />
        </Group>
      ) : failed ? (
        <Retry onPress={load} />
      ) : (
        <ActivityIndicator color={theme.textMuted} />
      )}
      {why && <FieldError text={t(why)} />}
    </Sheet>
  );
}

/** เพิ่มรูป: the phone's camera or its album. */
export function AddPhotoSheet({ page, onClose }: JobSheetProps) {
  const { t } = useLang();
  const { theme } = useTheme();
  const [sending, setSending] = useState(false);
  const { why, setWhy, run } = useSheetSave(onClose);
  const pick = async (from: "camera" | "library") => {
    if (sending) return;
    setWhy(null);
    // Opened in the tap itself: a browser refuses its file chooser any later.
    const photo = await pickPhoto(from);
    if (!photo) return;
    setSending(true);
    await run(page.save((f, base, token, id) => addPhoto(f, base, token, id, photo)));
    setSending(false);
  };
  return (
    <Sheet title={t({ th: "เพิ่มรูป", en: "Add a photo" })} onClose={onClose}>
      {sending ? (
        <ActivityIndicator color={theme.textMuted} />
      ) : (
        <Group>
          <PickRows
            rows={[
              { key: "camera", label: t({ th: "ถ่ายรูป", en: "Take a photo" }) },
              { key: "library", label: t({ th: "เลือกจากคลังภาพ", en: "Choose from the album" }) },
            ]}
            onPick={(from) => void pick(from)}
          />
        </Group>
      )}
      {why && <FieldError text={t(why)} />}
    </Sheet>
  );
}

/** One photo, whole, with ลบรูปนี้ while the job is open. */
export function PhotoSheet(props: JobSheetProps & { photoId: string; canRemove: boolean }) {
  const { page, job, photoId, onClose } = props;
  const { t } = useLang();
  const { why, run } = useSheetSave(onClose);
  const at = job.photos.findIndex((p) => p.id === photoId) + 1;
  const n = job.photos.length;
  const title = t({ th: `รูป ${at} จาก ${n}`, en: `Photo ${at} of ${n}` });
  return (
    <Sheet title={title} closeLabel={t({ th: "ปิด", en: "Close" })} onClose={onClose} tall>
      <PrivateImage
        path={jobPhotoPath(job.id, photoId)}
        label={title}
        style={styles.photo}
        fit="contain"
      />
      {props.canRemove && (
        <RemoveLink
          label={t({ th: "ลบรูปนี้", en: "Delete this photo" })}
          onPress={() =>
            void run(page.save((f, base, token, id) => removePhoto(f, base, token, id, photoId)))
          }
        />
      )}
      {why && <FieldError text={t(why)} />}
    </Sheet>
  );
}

/** ย้อนกลับ: pick an earlier step. */
export function BackSheet({ page, job, onClose }: JobSheetProps) {
  const { t } = useLang();
  const steps = backSteps(job.status);
  const [to, setTo] = useState<JobStatus | undefined>(steps[0]);
  const { why, run } = useSheetSave(onClose);
  return (
    <Sheet
      title={t({ th: "ย้อนไปขั้น", en: "Go back to" })}
      onClose={onClose}
      onDone={() => {
        if (!to) return;
        void run(page.save((f, base, token, id) => moveJob(f, base, token, id, to), true));
      }}
    >
      <Group>
        <PickRows
          rows={steps.map((s) => ({ key: s, label: t(STATUS_LABEL[s]) }))}
          picked={to ? [to] : []}
          onPick={setTo}
        />
      </Group>
      {why && <FieldError text={t(why)} />}
    </Sheet>
  );
}

/** ยกเลิกงาน: with the reason; its parts go back on the shelf. */
export function CancelSheet({ page, job, onClose }: JobSheetProps) {
  const { t } = useLang();
  const { theme } = useTheme();
  const [reason, setReason] = useState("");
  const { why, setWhy, run } = useSheetSave(onClose);
  const cancel = () => {
    if (!reason.trim()) return setWhy({ th: "ใส่เหตุผล", en: "Enter the reason" });
    void run(page.save((f, base, token, id) => cancelJob(f, base, token, id, reason), true));
  };
  return (
    <Sheet
      title={t({ th: "ยกเลิกงาน", en: "Cancel the job" })}
      sub={plateLine(job.licensePlate, job.plateProvince)}
      closeLabel={t({ th: "ปิด", en: "Close" })}
      onClose={onClose}
    >
      <SheetLabel text={t({ th: "เหตุผล (จำเป็น)", en: "Reason (required)" })} />
      <Group>
        <TextInput
          value={reason}
          maxLength={500}
          onChangeText={(v) => {
            setReason(v);
            setWhy(null);
          }}
          placeholder={t({
            th: "เช่น ลูกค้าเปลี่ยนใจ",
            en: "e.g. the customer changed their mind",
          })}
          placeholderTextColor={theme.textFaint}
          accessibilityLabel={t({ th: "เหตุผล", en: "Reason" })}
          style={[TYPE.body, styles.reason, { color: theme.text }]}
        />
        {why && <FieldError text={t(why)} />}
      </Group>
      <BigButton label={t({ th: "ยกเลิกงาน", en: "Cancel job" })} onPress={cancel} />
    </Sheet>
  );
}

/** รับประกัน: the owner's own, while the bill is made. */
export function WarrantySheet({ page, job, onClose }: JobSheetProps) {
  const { t } = useLang();
  const kept = job.warranty;
  const [unit, setUnit] = useState(kept?.unit ?? "month");
  const [count, setCount] = useState(kept ? String(kept.count) : "");
  const [note, setNote] = useState(kept?.note ?? "");
  const [onBill, setOnBill] = useState(kept?.onBill ?? true);
  const { why, setWhy, run } = useSheetSave(onClose);
  const save = () => {
    const read = warrantyInput({ count, unit, note, onBill });
    if ("problem" in read) return setWhy(read.problem);
    void run(page.save((f, base, token, id) => setWarranty(f, base, token, id, read.warranty)));
  };
  return (
    <Sheet title={t({ th: "รับประกัน", en: "Warranty" })} onClose={onClose}>
      <Segmented
        label={t({ th: "หน่วย", en: "Unit" })}
        options={[
          { value: "month", label: t({ th: "เดือน", en: "Months" }) },
          { value: "day", label: t({ th: "วัน", en: "Days" }) },
        ]}
        value={unit}
        onChange={setUnit}
      />
      <Group>
        <FieldRow
          label={
            unit === "month" ? t({ th: "กี่เดือน", en: "Months" }) : t({ th: "กี่วัน", en: "Days" })
          }
          value={count}
          placeholder={
            unit === "month"
              ? t({ th: "เช่น 6", en: "e.g. 6" })
              : t({ th: "เช่น 30", en: "e.g. 30" })
          }
          keyboardType="number-pad"
          onChange={(v) => {
            setCount(v);
            setWhy(null);
          }}
          error={why && t(why)}
        />
        <FieldRow
          label={t({ th: "ครอบคลุม", en: "Covers" })}
          value={note}
          placeholder={t({ th: "ไม่บังคับ", en: "Optional" })}
          onChange={setNote}
        />
        <SwitchRow
          label={t({ th: "แสดงบนบิล", en: "Show on the bill" })}
          value={onBill}
          onChange={setOnBill}
          last
        />
      </Group>
      {kept && (
        <RemoveLink
          label={t({ th: "เอารับประกันออก", en: "Remove the warranty" })}
          onPress={() =>
            void run(page.save((f, base, token, id) => setWarranty(f, base, token, id, null)))
          }
        />
      )}
      <BigButton label={t({ th: "บันทึก", en: "Save" })} onPress={save} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  photo: { width: "100%", height: 440, borderRadius: RADIUS.card },
  reason: { padding: SPACE.l, outlineStyle: "none" } as never,
});

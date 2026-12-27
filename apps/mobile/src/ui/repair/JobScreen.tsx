import { canSetWarranty, isWorkStep } from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { carPath } from "@/lib/customerPage";
import type { CarDetail } from "@/lib/customersApi";
import { formatBaht } from "@/lib/money";
import { parseDayField, shortDate } from "@/lib/orderList";
import { jobPhotoPath, moveJob, setMechanics, type Job, type JobLine } from "@/lib/repairApi";
import {
  PATH,
  backSteps,
  hasRecord,
  jobsUi,
  linePhotoAndCode,
  lineTotal,
  liveLines,
  mainAction,
  pathStep,
  statusText,
  untilText,
  waitingLines,
  warrantyText,
} from "@/lib/repairPage";
import { useAuth, useLang, useTheme } from "../AppProviders";
import { APP_FONT_STYLE } from "../appFont";
import { CodeCopy } from "../CodeCopy";
import { LineIcon } from "../LineIcon";
import { ICON } from "../orders/icons";
import { Group, SectionTitle, SmallButton } from "../orders/parts";
import { PrivateImage } from "../orders/PrivateImage";
import { ChoiceRow } from "../pos/fields";
import { usePos } from "../pos/PosSessionProvider";
import { useCarWords } from "../pos/useCarWords";
import { useScreenChrome } from "../ScreenChrome";
import { RADIUS, SPACE, TYPE } from "../theme";
import { JobBillSheet } from "./JobBillSheet";
import { AddJobPartSheet, AddJobServiceSheet, JobLineSheet, WaitPartSheet } from "./JobLineSheets";
import { JobPaySheet } from "./JobPaySheet";
import {
  AddPhotoSheet,
  BackSheet,
  CancelSheet,
  MechanicsSheet,
  PhotoSheet,
  WarrantySheet,
} from "./JobSheets";
import { JOB_ICON, PlainRow, QuietButton, StatusDot, Thumb } from "./parts";
import { useCarRecord } from "./useCarRecord";
import { useJob, type JobPage } from "./useJob";
import { useStaffNames } from "./useStaffNames";

type Open =
  | "mechanics"
  | "addPhoto"
  | "part"
  | "service"
  | "wait"
  | "back"
  | "cancel"
  | "warranty"
  | "bill"
  | "pay"
  | { photo: string }
  | { line: string };

/** One repair job: the car, where the job stands, its photos and items, and the next step's button. */
export function JobScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const { theme } = useTheme();
  const router = useRouter();
  const page = useJob(id);
  const [open, setOpen] = useState<Open | null>(null);
  const { job } = page;
  const car = useCarRecord(job);
  const main = job && mainAction(job.status);

  const go = async () => {
    if (!job || !main) return;
    if (main.does === "bill") return setOpen("bill");
    const { to } = main.does;
    const how = await page.save((f, base, token, j) => moveJob(f, base, token, j, to), true);
    // ซ่อมเสร็จ makes the bill, and it opens at once.
    if (how === "saved" && to === "ready") setOpen("bill");
    if (how === "saved" || how === "busy") return;
    page.setAlert(how);
    page.showToast(how);
  };

  useScreenChrome(null, main ? [{ label: t(main.label), onPress: () => void go() }] : [], {
    back: {
      label: t({ th: "งานซ่อม", en: "Repair jobs" }),
      onPress: () => (router.canGoBack() ? router.back() : router.replace("/jobs" as never)),
    },
    ownTitle: true,
    toast: page.toast ? { title: t(page.toast), detail: "" } : null,
  });

  if (!job) {
    return page.failed ? (
      <View style={styles.retry}>
        <Text style={[TYPE.subhead, styles.grow, { color: theme.text }]}>{t(page.failed)}</Text>
        <SmallButton
          label={t({ th: "ลองอีกครั้ง", en: "Try again" })}
          onPress={() => void page.load()}
        />
      </View>
    ) : (
      <ActivityIndicator color={theme.textMuted} style={{ marginTop: SPACE.xxxl }} />
    );
  }

  const ui = jobsUi(job.status);
  const noRecord = car !== null && !hasRecord(car, job.saleId);
  return (
    <View>
      <Header job={job} />
      {page.alert && <Alert text={page.alert} />}
      {job.cancelReason ? (
        <>
          <SectionTitle text={t({ th: "เหตุผลที่ยกเลิก", en: "Why it was cancelled" })} />
          <Group>
            <Text style={[TYPE.body, styles.padded, { color: theme.text }]}>
              {job.cancelReason}
            </Text>
          </Group>
        </>
      ) : null}
      <About job={job} canPick={ui.people} onOpen={setOpen} />
      <Photos job={job} canAdd={ui.open} onOpen={setOpen} />
      <Items job={job} canEdit={ui.lines} onOpen={setOpen} />
      {isWorkStep(job.status) && <Waiting job={job} onOpen={setOpen} />}
      <WarrantyCard job={job} onOpen={setOpen} />
      <View style={styles.quiet}>
        <QuietButton
          icon={JOB_ICON.history}
          label={
            noRecord
              ? t({ th: "ไม่มีประวัติ", en: "No history" })
              : t({ th: "ดูประวัติ", en: "See history" })
          }
          disabled={noRecord}
          onPress={() => router.push(carPath(job.licensePlate, job.plateProvince) as never)}
        />
        {backSteps(job.status).length > 0 && (
          <QuietButton
            icon={JOB_ICON.back}
            label={t({ th: "ย้อนกลับ", en: "Go back a step" })}
            onPress={() => setOpen("back")}
          />
        )}
        {ui.open && (
          <QuietButton
            icon={ICON.ban}
            label={t({ th: "ยกเลิกงาน", en: "Cancel job" })}
            onPress={() => setOpen("cancel")}
          />
        )}
      </View>
      {/* The last button keeps clear of the pinned one. */}
      <View style={{ height: 40 }} />
      <OpenSheet page={page} job={job} car={car} open={open} onOpen={setOpen} />
    </View>
  );
}

function OpenSheet(props: {
  page: JobPage;
  job: Job;
  car: CarDetail | null;
  open: Open | null;
  onOpen: (o: Open | null) => void;
}) {
  const { page, job, open, onOpen } = props;
  const onClose = () => onOpen(null);
  const names = useStaffNames();
  if (open === null) return null;
  const same = { page, job, onClose };
  if (typeof open === "object") {
    if ("photo" in open) {
      return job.photos.some((p) => p.id === open.photo) ? (
        <PhotoSheet {...same} photoId={open.photo} canRemove={jobsUi(job.status).open} />
      ) : null;
    }
    const line = liveLines(job.lines).find((l) => l.id === open.line);
    return line ? <JobLineSheet page={page} line={line} onClose={onClose} /> : null;
  }
  switch (open) {
    case "mechanics":
      return (
        <MechanicsSheet
          names={names}
          picked={job.mechanics.map((m) => m.userId)}
          onJob={job.mechanics}
          onSave={(ids) => page.save((f, base, token, id) => setMechanics(f, base, token, id, ids))}
          onClose={onClose}
        />
      );
    case "addPhoto":
      return <AddPhotoSheet {...same} />;
    case "part":
      return <AddJobPartSheet page={page} onClose={onClose} />;
    case "service":
      return <AddJobServiceSheet page={page} onClose={onClose} />;
    case "wait":
      return <WaitPartSheet page={page} onClose={onClose} />;
    case "back":
      return <BackSheet {...same} />;
    case "cancel":
      return <CancelSheet {...same} />;
    case "warranty":
      return <WarrantySheet {...same} />;
    case "bill":
      return (
        <JobBillSheet job={job} car={props.car} onPay={() => onOpen("pay")} onClose={onClose} />
      );
    // Paid or not, the way out is the bill.
    case "pay":
      return <JobPaySheet {...same} onClose={() => onOpen("bill")} />;
  }
}

/** The plate over its province, the car beside it, then where the job stands. */
function Header({ job }: { job: Job }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const carWords = useCarWords();
  const car = carWords(job.vehicle);
  const now = pathStep(job.status);
  return (
    <>
      <View style={styles.header}>
        <View style={styles.grow}>
          <Text style={[TYPE.largeTitle, { color: theme.text }]} accessibilityRole="header">
            {job.licensePlate}
          </Text>
          <Text style={[styles.province, { color: theme.text }]}>{job.plateProvince}</Text>
        </View>
        <View style={styles.car}>
          {car.brand ? (
            <Text style={[TYPE.body, { color: theme.text }]}>{t(car.brand)}</Text>
          ) : null}
          {car.model.en ? (
            <Text style={[TYPE.subhead, styles.right, { color: theme.textMuted }]}>
              {t(car.model)}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.status}>
        <StatusDot status={job.status} text={t(statusText(job.status, job))} />
      </View>
      {now !== null && (
        <View style={styles.path}>
          {PATH.map((p, i) => (
            <View key={p.en} style={styles.step}>
              <View
                style={[
                  styles.bar,
                  {
                    backgroundColor:
                      i < now ? theme.text : i === now ? theme.primary : theme.border,
                  },
                ]}
              />
              <Text
                style={[
                  TYPE.caption,
                  styles.stepText,
                  { color: i === now ? theme.text : theme.textMuted },
                ]}
                numberOfLines={1}
              >
                {t(p)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

function Alert({ text }: { text: Phrase }) {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.alert,
        { backgroundColor: theme.surface, borderWidth: theme.cardLine, borderColor: theme.border },
      ]}
      accessibilityRole="alert"
    >
      <LineIcon d={ICON.alert} color={theme.danger} size={18} strokeWidth={2.4} />
      <Text style={[TYPE.subhead, styles.grow, { color: theme.danger }]}>{t(text)}</Text>
    </View>
  );
}

function About(props: { job: Job; canPick: boolean; onOpen: (o: Open) => void }) {
  const { job } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  const people = job.mechanics.map((m) => m.name).join(", ");
  const label = t({ th: "ช่าง", en: "Mechanic" });
  return (
    <>
      <SectionTitle text={t({ th: "งาน", en: "Job" })} />
      <Group>
        {job.problem ? (
          <>
            <View style={[styles.padded, { gap: 2 }]}>
              <Text style={[TYPE.footnote, { color: theme.textMuted }]}>
                {t({ th: "อาการ", en: "Problem" })}
              </Text>
              <Text style={[TYPE.body, { color: theme.text }]}>{job.problem}</Text>
            </View>
            <View style={[styles.hairline, { backgroundColor: theme.border }]} />
          </>
        ) : null}
        {job.mileageKm !== null && (
          <PlainRow
            label={t({ th: "เลขไมล์", en: "Mileage" })}
            value={`${job.mileageKm.toLocaleString("en-US")} km`}
          />
        )}
        {props.canPick ? (
          <ChoiceRow
            label={label}
            value={people || t({ th: "เลือกช่าง", en: "Pick" })}
            onPress={() => props.onOpen("mechanics")}
          />
        ) : (
          people !== "" && <PlainRow label={label} value={people} />
        )}
        <PlainRow label={t({ th: "เลขงาน", en: "Job number" })} value={job.jobNumber} last />
      </Group>
    </>
  );
}

function Photos(props: { job: Job; canAdd: boolean; onOpen: (o: Open) => void }) {
  const { job } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  const n = job.photos.length;
  if (n === 0 && !props.canAdd) return null;
  return (
    <>
      <SectionTitle
        text={n ? t({ th: `รูป (${n})`, en: `Photos (${n})` }) : t({ th: "รูป", en: "Photos" })}
      />
      <View style={styles.photos}>
        {job.photos.map((p, i) => (
          <PrivateImage
            key={p.id}
            path={jobPhotoPath(job.id, p.id)}
            label={t({ th: `รูป ${i + 1}`, en: `Photo ${i + 1}` })}
            style={styles.tile}
            onPress={() => props.onOpen({ photo: p.id })}
          />
        ))}
        {props.canAdd && (
          <Pressable
            onPress={() => props.onOpen("addPhoto")}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.tile,
              styles.addTile,
              { backgroundColor: pressed ? theme.border : theme.hover },
            ]}
          >
            <LineIcon d={JOB_ICON.camera} color={theme.text} size={24} />
            <Text style={[TYPE.footnote, { color: theme.text }]}>
              {t({ th: "เพิ่มรูป", en: "Add" })}
            </Text>
          </Pressable>
        )}
      </View>
    </>
  );
}

function Items(props: { job: Job; canEdit: boolean; onOpen: (o: Open) => void }) {
  const { job, canEdit } = props;
  const { t } = useLang();
  const { theme } = useTheme();
  const lines = liveLines(job.lines);
  // เข้าใหม่ has nothing to price yet; a closed job without items has nothing to show.
  if (lines.length === 0 && (!canEdit || job.status === "in")) return null;
  return (
    <>
      <SectionTitle
        text={
          lines.length
            ? t({ th: `รายการ (${lines.length})`, en: `Items (${lines.length})` })
            : t({ th: "รายการ", en: "Items" })
        }
      />
      {lines.length > 0 && (
        <Group>
          {lines.map((l) => (
            <ItemRow
              key={l.id}
              line={l}
              onPress={canEdit ? () => props.onOpen({ line: l.id }) : undefined}
            />
          ))}
          <View style={styles.total}>
            <Text style={[TYPE.headline, styles.grow, { color: theme.text }]}>
              {t({ th: "รวมทั้งสิ้น", en: "Total" })}
            </Text>
            <Text style={[TYPE.headline, { color: theme.text }]}>
              {formatBaht(job.totalSatang)}
            </Text>
          </View>
        </Group>
      )}
      {canEdit && (
        <View style={[styles.adds, lines.length > 0 && { marginTop: SPACE.m }]}>
          <AddButton
            label={t({ th: "เพิ่มสินค้า", en: "Add part" })}
            dark
            onPress={() => props.onOpen("part")}
          />
          <AddButton
            label={t({ th: "เพิ่มบริการ", en: "Add service" })}
            onPress={() => props.onOpen("service")}
          />
        </View>
      )}
    </>
  );
}

/** รออะไหล่, only when it happens: the parts the job waits for and when each arrives. */
function Waiting({ job, onOpen }: { job: Job; onOpen: (o: Open) => void }) {
  const { t } = useLang();
  const lines = waitingLines(job.lines);
  return (
    <>
      <SectionTitle text={t({ th: "รออะไหล่", en: "Waiting for parts" })} />
      {lines.length > 0 && (
        <Group>
          {lines.map((l, i) => (
            <ChoiceRow
              key={l.id}
              label={l.description}
              sub={
                l.expectedAt === null
                  ? t({ th: "ใส่วันที่มาถึง", en: "Set the arrival" })
                  : t(untilText(l.expectedAt))
              }
              onPress={() => onOpen({ line: l.id })}
              last={i === lines.length - 1}
            />
          ))}
        </Group>
      )}
      <View style={[styles.adds, lines.length > 0 && { marginTop: SPACE.m }]}>
        <AddButton
          label={t({ th: "เพิ่มอะไหล่ที่รอ", en: "Add a part to wait for" })}
          onPress={() => onOpen("wait")}
        />
      </View>
    </>
  );
}

function AddButton(props: { label: string; dark?: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const ink = props.dark ? theme.bg : theme.text;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={[styles.add, { backgroundColor: props.dark ? theme.text : theme.hover }]}
    >
      <LineIcon d={ICON.plus} color={ink} size={16} strokeWidth={2.4} />
      <Text style={[TYPE.subhead, { color: ink, fontWeight: "600" }]}>{props.label}</Text>
    </Pressable>
  );
}

/** The name opens the item; the code beside it copies, so the two are never one inside the other. */
function ItemRow({ line, onPress }: { line: JobLine; onPress?: () => void }) {
  const { t } = useLang();
  const { theme } = useTheme();
  const { imageKey, code } = linePhotoAndCode(line, usePos().data.products);
  const off = line.discountSatang
    ? t({
        th: ` · ลด ${formatBaht(line.discountSatang)}`,
        en: ` · ${formatBaht(line.discountSatang)} off`,
      })
    : "";
  return (
    <View style={[styles.item, { borderBottomColor: theme.border }]}>
      <Thumb
        imageKey={imageKey}
        icon={line.lineType === "service" ? JOB_ICON.wrench : ICON.box}
        size={56}
      />
      <View style={styles.grow}>
        <Pressable
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole={onPress ? "button" : undefined}
          accessibilityLabel={
            onPress
              ? t({ th: `แก้ ${line.description}`, en: `Edit ${line.description}` })
              : undefined
          }
          hitSlop={8}
          style={styles.itemName}
        >
          <Text style={[TYPE.body, styles.grow, { color: theme.text }]} numberOfLines={2}>
            {line.description}
          </Text>
          <Text style={[TYPE.body, { color: theme.text }]}>{formatBaht(lineTotal(line))}</Text>
          {onPress && (
            <LineIcon d={ICON.chevron} color={theme.textFaint} size={15} strokeWidth={2.4} />
          )}
        </Pressable>
        {code ? <CodeCopy code={code} style={[TYPE.subhead, { color: theme.textMuted }]} /> : null}
        <Text style={[TYPE.subhead, { color: theme.textMuted }]}>
          {formatBaht(line.unitPriceSatang)} × {line.quantity}
          {off}
        </Text>
      </View>
    </View>
  );
}

/** รับประกัน: the owner sets it while the bill is made; afterwards everyone reads its last day. */
function WarrantyCard({ job, onOpen }: { job: Job; onOpen: (o: Open) => void }) {
  const { t } = useLang();
  const auth = useAuth();
  const w = job.warranty;
  const maySet =
    job.status === "ready" && auth.status === "signed-in" && canSetWarranty(auth.staff.role);
  if (!w && !maySet) return null;
  const endDay = w?.endsOn ? parseDayField(w.endsOn) : null;
  const end = endDay === null ? null : shortDate(endDay);
  const year = endDay === null ? 0 : new Date(endDay).getFullYear();
  return (
    <>
      <SectionTitle text={t({ th: "รับประกัน", en: "Warranty" })} />
      <Group>
        {maySet ? (
          <ChoiceRow
            label={w ? t(warrantyText(w)) : t({ th: "เพิ่มรับประกัน", en: "Add a warranty" })}
            sub={w?.note ?? undefined}
            action={!w}
            onPress={() => onOpen("warranty")}
            last
          />
        ) : (
          w && (
            <PlainRow
              label={t(warrantyText(w))}
              value={
                end
                  ? t({ th: `ถึง ${end.th} ${year + 543}`, en: `until ${end.en} ${year}` })
                  : (w.note ?? "")
              }
              last
            />
          )
        )}
      </Group>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  right: { textAlign: "right" },
  retry: { flexDirection: "row", alignItems: "center", gap: SPACE.s, marginTop: SPACE.m },
  header: {
    marginTop: SPACE.s,
    marginHorizontal: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.l,
  },
  province: { ...APP_FONT_STYLE, fontSize: 22, lineHeight: 29, fontWeight: "600" },
  car: { alignItems: "flex-end", maxWidth: "45%" },
  status: { marginTop: SPACE.l, marginHorizontal: 2 },
  path: { marginTop: SPACE.m, marginHorizontal: 2, flexDirection: "row", gap: SPACE.xs },
  step: { flex: 1, gap: 5 },
  bar: { height: 4, borderRadius: 2 },
  stepText: { fontWeight: "400" },
  alert: {
    marginTop: SPACE.l,
    borderRadius: RADIUS.card,
    padding: SPACE.l,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
  },
  padded: { padding: SPACE.l },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: SPACE.l },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  tile: { width: 80, height: 80, borderRadius: RADIUS.thumb },
  addTile: { alignItems: "center", justifyContent: "center", gap: 2 },
  item: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemName: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  total: {
    minHeight: 52,
    paddingHorizontal: SPACE.l,
    flexDirection: "row",
    alignItems: "center",
  },
  adds: { flexDirection: "row", gap: SPACE.s },
  add: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  quiet: { marginTop: SPACE.xxl, gap: SPACE.s },
});

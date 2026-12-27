import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { plateLine } from "@/lib/customerPage";
import type { JobSummary, JobTab } from "@/lib/repairApi";
import { JOB_TABS, jobSections, searchJobs, statusText, tabCounts } from "@/lib/repairPage";
import { Retry } from "../affiliate/parts";
import { APP_FONT_STYLE } from "../appFont";
import { useLang, useTheme } from "../AppProviders";
import { LineIcon } from "../LineIcon";
import { ICON } from "../orders/icons";
import { CountTabs } from "../orders/StatusTabs";
import { useCarWords } from "../pos/useCarWords";
import { useScreenChrome } from "../ScreenChrome";
import { RADIUS, SPACE, TYPE } from "../theme";
import { JOB_ICON, StatusDot } from "./parts";
import { useJobs } from "./useJobs";

/**
 * งานซ่อม's board (owner, 27 Dec 2026: "no need to divided to who handle it, just total"): every job,
 * a tab per step with its count, by the day the car came in. The tab stays in the address, so ‹ back finds it again.
 */
export function JobsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useLang();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<JobTab>(
    () => JOB_TABS.find((x) => x.key === params.tab)?.key ?? "open",
  );
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState("");
  const { board, failed, load, clear } = useJobs({ tab, all: searching });

  const search = (on: boolean) => {
    clear();
    setSearching(on);
    setTyped("");
  };

  useScreenChrome(
    searching
      ? null
      : [
          {
            label: t({ th: "เปิดงาน", en: "Open a job" }),
            icon: ICON.plus,
            main: true,
            onPress: () => router.push("/jobs/new" as never),
          },
          {
            label: t({ th: "ค้นหา", en: "Search" }),
            icon: ICON.search,
            onPress: () => search(true),
          },
        ],
    [],
    {
      title: t({ th: "งานซ่อม", en: "Repair jobs" }),
      search: searching
        ? {
            value: typed,
            placeholder: t({ th: "ทะเบียนรถ หรือเลขงาน", en: "Plate or job number" }),
            onChange: setTyped,
            onClose: () => search(false),
          }
        : null,
    },
  );

  const wait = failed ? (
    <Retry onPress={load} />
  ) : (
    <ActivityIndicator color={theme.textMuted} style={{ marginTop: SPACE.xxxl }} />
  );

  if (searching) {
    if (!board) return wait;
    const found = searchJobs(board.jobs, typed);
    if (!typed.trim()) return null;
    return (
      <View>
        <Text style={[TYPE.title2, styles.found, { color: theme.text }]} accessibilityRole="header">
          {t({ th: `พบ ${found.length} งาน`, en: `${found.length} found` })}
        </Text>
        <Rows jobs={found} />
      </View>
    );
  }

  return (
    <View>
      {!board ? (
        wait
      ) : (
        <>
          <CountTabs
            tabs={JOB_TABS}
            value={tab}
            counts={tabCounts(board.counts)}
            onPick={(next) => {
              setTab(next);
              router.setParams({ tab: next });
            }}
          />
          {failed && <Retry onPress={load} />}
          {board.jobs.length === 0 ? (
            <View style={styles.empty}>
              <LineIcon d={JOB_ICON.wrench} color={theme.textMuted} size={48} strokeWidth={1.6} />
              <Text style={[TYPE.title2, styles.emptyText, { color: theme.text }]}>
                {t({ th: "ยังไม่มีงานซ่อม", en: "No repair jobs yet" })}
              </Text>
            </View>
          ) : (
            jobSections(board.jobs, board.at).map((s) => (
              <View key={s.title.en}>
                <Text
                  style={[TYPE.title2, styles.day, { color: theme.text }]}
                  accessibilityRole="header"
                >
                  {t(s.title)}
                </Text>
                <Rows jobs={s.rows} />
              </View>
            ))
          )}
        </>
      )}
    </View>
  );
}

function Rows({ jobs }: { jobs: readonly JobSummary[] }) {
  return jobs.map((j, i) => (
    <JobRow key={j.id} job={j} first={i === 0} last={i === jobs.length - 1} />
  ));
}

function JobRow({ job, first, last }: { job: JobSummary; first: boolean; last: boolean }) {
  const { theme } = useTheme();
  const { t } = useLang();
  const router = useRouter();
  const carWords = useCarWords();
  const about = [t(carWords(job.vehicle).line), job.problem].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={() => router.push(`/jobs/${encodeURIComponent(job.id)}` as never)}
      accessibilityRole="link"
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        { backgroundColor: pressed ? theme.hover : theme.surface },
      ]}
    >
      <View
        style={[
          styles.rowIn,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.words}>
          <Text style={[TYPE.headline, { color: theme.text }]} numberOfLines={1}>
            {plateLine(job.licensePlate, job.plateProvince)}
          </Text>
          {about ? (
            <Text style={[TYPE.subhead, { color: theme.textMuted }]} numberOfLines={1}>
              {about}
            </Text>
          ) : null}
          <View style={styles.foot}>
            <View style={styles.grow}>
              <StatusDot status={job.status} text={t(statusText(job.status, job))} />
            </View>
            <Text style={[TYPE.subhead, styles.who, { color: theme.textMuted }]} numberOfLines={1}>
              {job.mechanics.join(", ")}
            </Text>
          </View>
        </View>
        <LineIcon d={ICON.chevron} color={theme.textFaint} size={15} strokeWidth={2.4} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  found: { marginBottom: SPACE.m },
  day: { marginTop: 26, marginBottom: SPACE.m },
  empty: { marginTop: 72, alignItems: "center", gap: SPACE.s },
  emptyText: { ...APP_FONT_STYLE, fontSize: 20 },
  row: { paddingLeft: SPACE.l },
  first: { borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card },
  last: { borderBottomLeftRadius: RADIUS.card, borderBottomRightRadius: RADIUS.card },
  rowIn: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    paddingVertical: SPACE.m,
    paddingRight: 14,
  },
  words: { flex: 1, minWidth: 0, gap: 1 },
  foot: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  grow: { flex: 1, minWidth: 0 },
  who: { maxWidth: "40%", textAlign: "right" },
});

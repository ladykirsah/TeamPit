import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { JOB_STAGES, stageCount, stageRoute, type JobStage } from "@/lib/homeJobs";
import type { JobCounts } from "@/lib/repairApi";
import { useLang, useTheme } from "../AppProviders";
import { DeskCard } from "../desk/DeskCard";
import { useWide } from "../desk/useWide";
import { ICON } from "../orders/icons";
import { JOB_ICON } from "../repair/parts";
import { SectionHeading } from "../SectionHeading";
import { SPACE, type Theme } from "../theme";
import { Tile } from "./parts";

const STAGE_ICON: Record<JobStage, string> = {
  checking: ICON.search,
  repairing: JOB_ICON.wrench,
  done: ICON.check,
};

/** The step dots' own colours on งานซ่อม. */
const stageColour = (stage: JobStage, theme: Theme) =>
  stage === "done" ? theme.success : stage === "repairing" ? theme.toShip : theme.primary;

/** งานซ่อม at เด่นแอร์: how many cars are being checked, being repaired, and done. */
export function JobStages({ counts, play }: { counts: JobCounts | null; play: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const wide = useWide();
  const title = t({ th: "งานซ่อม", en: "Repair jobs" });
  const more = {
    label: t({ th: "รับงานใหม่", en: "Take a new job" }),
    onPress: () => router.push("/jobs/new" as never),
  };
  const tiles = JOB_STAGES.map((stage, i) => (
    <Tile
      key={stage.key}
      label={t(stage.label)}
      count={counts && stageCount(stage.key, counts)}
      icon={STAGE_ICON[stage.key]}
      colour={stageColour(stage.key, theme)}
      inCard={wide}
      third
      rise={i}
      play={play}
      onPress={() => router.push(stageRoute(stage.key, counts) as never)}
    />
  ));
  return wide ? (
    <DeskCard title={title} action={more}>
      <View style={styles.stagesWide}>{tiles}</View>
    </DeskCard>
  ) : (
    <>
      <SectionHeading title={title} more={more} />
      <View style={styles.tiles}>{tiles}</View>
    </>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  stagesWide: { flexDirection: "row", gap: SPACE.m },
});

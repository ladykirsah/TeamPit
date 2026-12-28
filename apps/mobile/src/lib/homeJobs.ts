import type { JobStatus } from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import type { JobCounts } from "./repairApi";
import { JOB_TABS, STATUS_LABEL } from "./repairPage";
import type { StaffRole } from "./signIn";

/**
 * The owner's หน้าหลัก also says how many cars are at each stage of repair at เด่นแอร์ (owner,
 * 28 Dec 2026), on the same page as online selling. Words and rules only, no screen code.
 */

/** The owner only: other roles keep their หน้าหลัก. */
export const showsJobStages = (role: StaffRole): boolean => role === "super_admin";

export type JobStage = "checking" | "repairing" | "done";

interface Stage {
  key: JobStage;
  label: Phrase;
  /** The steps counted here; the first is the stage's own. */
  statuses: readonly JobStatus[];
}

/** Every open step is in one stage. Done is a car still to collect: once paid, it has left. */
export const JOB_STAGES: readonly Stage[] = [
  { key: "checking", label: STATUS_LABEL.check, statuses: ["check", "in", "estimate", "agreed"] },
  { key: "repairing", label: STATUS_LABEL.working, statuses: ["working", "waiting_parts"] },
  { key: "done", label: { th: "ซ่อมเสร็จ", en: "Done" }, statuses: ["ready"] },
];

const statusesOf = (stage: JobStage) => JOB_STAGES.find((s) => s.key === stage)!.statuses;

export const stageCount = (stage: JobStage, counts: JobCounts): number =>
  statusesOf(stage).reduce((n, s) => n + (counts[s] ?? 0), 0);

/** งานซ่อม on the tab that holds all the stage's cars; ยังไม่เสร็จ when no single tab does. */
export function stageRoute(stage: JobStage, counts: JobCounts | null): string {
  const statuses = statusesOf(stage);
  const held = statuses.filter((s) => (counts?.[s] ?? 0) > 0);
  const only = held.length === 0 ? statuses[0] : held.length === 1 ? held[0] : undefined;
  const tab = JOB_TABS.find((t) => t.key === only)?.key ?? "open";
  return `/jobs?tab=${tab}`;
}

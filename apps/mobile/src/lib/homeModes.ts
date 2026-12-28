import type { JobStatus } from "@l-shopee/core";
import type { Phrase } from "@l-shopee/shared/lang";
import type { ShopReach } from "@l-shopee/shared/nav";
import type { JobCounts } from "./repairApi";
import { JOB_TABS, STATUS_LABEL } from "./repairPage";
import type { StaffRole } from "./signIn";

/**
 * The owner's หน้าหลัก has two modes (owner, 28 Dec 2026): เด่นแอร์, how many cars are at each stage
 * of repair, and ขายออนไลน์, the page as it was. Words and rules only, no screen code.
 */
export type HomeMode = "shop" | "online";

export const HOME_MODES: readonly { value: HomeMode; label: Phrase }[] = [
  { value: "shop", label: { th: "เด่นแอร์", en: "Den Air" } },
  { value: "online", label: { th: "ขายออนไลน์", en: "Online selling" } },
];

/** The owner only, and only at a shop that sells online (the AirPlus website). */
export const showsModes = (role: StaffRole, shop?: ShopReach): boolean =>
  role === "super_admin" && shop?.airplus !== false;

/** The mode in the address, so ‹ back finds it again. */
export const homeMode = (param: string | undefined): HomeMode =>
  param === "online" ? "online" : "shop";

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

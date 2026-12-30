import type { JobLineState, JobStatus, Warranty } from "@l-shopee/core";
import { session } from "./scanApi";
import type { FetchFn } from "./signIn";

/** งานซ่อม's calls (plan 10.1). Every change answers with the whole job, so the page never guesses. */

export interface JobSummary {
  id: string;
  jobNumber: string;
  status: JobStatus;
  licensePlate: string;
  plateProvince: string;
  vehicle: string | null;
  problem: string | null;
  mechanics: string[];
  totalSatang: number;
  waitUntil: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface JobLine {
  id: string;
  lineType: "part" | "service";
  productVariantId: string | null;
  description: string;
  quantity: number;
  unitPriceSatang: number;
  discountSatang: number;
  state: JobLineState;
  expectedAt: number | null;
}

export interface Job extends Omit<JobSummary, "mechanics"> {
  mileageKm: number | null;
  cancelReason: string | null;
  saleId: string | null;
  billIssuedAt: number | null;
  paymentMethod: "cash" | "promptpay" | null;
  closedAt: number | null;
  lines: JobLine[];
  mechanics: { userId: string; name: string }[];
  photos: { id: string }[];
  /** Its history, oldest first: each step and who took it. */
  events?: { kind: string; userName: string | null }[];
  warranty: (Warranty & { endsOn: string | null }) | null;
}

export type JobTab = "open" | JobStatus;
export type JobCounts = Partial<Record<JobStatus, number>>;

/** A part that stops a step: not in the system yet, or none on the shelf. */
export interface MissingPart {
  lineId: string;
  description: string;
  reason: "not_linked" | "not_in_stock";
}

/** What the server refused: its short code, and the parts when some are missing. */
export class JobRefusal extends Error {
  constructor(
    readonly code: string,
    readonly parts: readonly MissingPart[] = [],
  ) {
    super(code);
  }
}

async function answer<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as {
    error?: unknown;
    parts?: MissingPart[];
  } | null;
  if (res.ok && body) return body as T;
  const code = typeof body?.error === "string" ? body.error : `http_${res.status}`;
  throw new JobRefusal(code, body?.parts);
}

const pathOf = (id: string, rest = "") => `/repair-jobs/${encodeURIComponent(id)}${rest}`;

async function change(
  fetchFn: FetchFn,
  url: string,
  token: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<Job> {
  const res = await fetchFn(url, {
    method,
    headers:
      body === undefined
        ? session(token)
        : { ...session(token), "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (await answer<{ job: Job }>(res)).job;
}

/** The board. No tab: every job, newest first (what search looks through). */
export async function fetchJobs(
  fetchFn: FetchFn,
  base: string,
  token: string,
  want: { tab?: JobTab },
): Promise<{ jobs: JobSummary[]; counts: JobCounts }> {
  const q = new URLSearchParams();
  if (want.tab === "open") q.set("open", "1");
  else if (want.tab) q.set("status", want.tab);
  const query = q.toString();
  return answer(
    await fetchFn(`${base}/repair-jobs${query ? `?${query}` : ""}`, { headers: session(token) }),
  );
}

export async function fetchJob(
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
): Promise<Job> {
  const res = await fetchFn(`${base}${pathOf(id)}`, { headers: session(token) });
  return (await answer<{ job: Job }>(res)).job;
}

/** Who can be put on a job: names only, so a mechanic may read it too. */
export async function fetchStaffNames(
  fetchFn: FetchFn,
  base: string,
  token: string,
): Promise<{ id: string; name: string }[]> {
  const res = await fetchFn(`${base}/staff/names`, { headers: session(token) });
  return (await answer<{ people: { id: string; name: string }[] }>(res)).people;
}

export interface OpenJob {
  licensePlate: string;
  plateProvince: string;
  vehicle: string | null;
  mileageKm: number | null;
  problem: string | null;
  /** Kept on the car's customer, never only on the job. */
  phone: string | null;
  mechanicIds: string[];
}

export const openJob = (fetchFn: FetchFn, base: string, token: string, input: OpenJob) =>
  change(fetchFn, `${base}/repair-jobs`, token, "POST", input);

export const moveJob = (fetchFn: FetchFn, base: string, token: string, id: string, to: JobStatus) =>
  change(fetchFn, `${base}${pathOf(id, "/status")}`, token, "POST", { to });

export interface NewLine {
  lineType: "part" | "service";
  productVariantId: string | null;
  description: string;
  quantity: number;
  unitPriceSatang: number;
  /** A part to wait for: when it should arrive. */
  expectedAt?: number | null;
}

export const addLine = (fetchFn: FetchFn, base: string, token: string, id: string, line: NewLine) =>
  change(fetchFn, `${base}${pathOf(id, "/lines")}`, token, "POST", line);

export interface LineChange {
  quantity?: number;
  unitPriceSatang?: number;
  discountSatang?: number;
  expectedAt?: number | null;
  productVariantId?: string;
}

const linePath = (id: string, lineId: string) => pathOf(id, `/lines/${encodeURIComponent(lineId)}`);

export const changeLine = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  lineId: string,
  patch: LineChange,
) => change(fetchFn, `${base}${linePath(id, lineId)}`, token, "PATCH", patch);

export const removeLine = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  lineId: string,
) => change(fetchFn, `${base}${linePath(id, lineId)}`, token, "DELETE");

export const setMechanics = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  userIds: string[],
) => change(fetchFn, `${base}${pathOf(id, "/mechanics")}`, token, "PUT", { userIds });

export const cancelJob = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  reason: string,
) => change(fetchFn, `${base}${pathOf(id, "/cancel")}`, token, "POST", { reason });

export const payJob = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  paymentMethod: "cash" | "promptpay",
) => change(fetchFn, `${base}${pathOf(id, "/pay")}`, token, "POST", { paymentMethod });

/** The owner's warranty; null takes it off. */
export const setWarranty = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  warranty: Warranty | null,
) =>
  change(
    fetchFn,
    `${base}${pathOf(id, "/warranty")}`,
    token,
    warranty ? "PUT" : "DELETE",
    warranty ?? undefined,
  );

/** A job's photo sits behind the session: PrivateImage fetches this path with it. */
export const jobPhotoPath = (id: string, photoId: string) =>
  pathOf(id, `/photos/${encodeURIComponent(photoId)}`);

export async function addPhoto(
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  photo: Blob,
): Promise<Job> {
  const res = await fetchFn(`${base}${pathOf(id, "/photos")}`, {
    method: "POST",
    headers: { ...session(token), "content-type": photo.type },
    body: photo,
  });
  return (await answer<{ job: Job }>(res)).job;
}

export const removePhoto = (
  fetchFn: FetchFn,
  base: string,
  token: string,
  id: string,
  photoId: string,
) => change(fetchFn, `${base}${jobPhotoPath(id, photoId)}`, token, "DELETE");

import type { Phrase } from "@l-shopee/shared/lang";
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/config";
import { requestCounter } from "@/lib/newestOnly";
import { JobRefusal, fetchJob, type Job } from "@/lib/repairApi";
import { jobTrouble } from "@/lib/repairPage";
import type { FetchFn } from "@/lib/signIn";
import { useAuth } from "../AppProviders";
import { usePos } from "../pos/PosSessionProvider";

const TOAST_MS = 2600;

/** How a save went: a sheet closes on "saved", and says why on a Phrase. */
export type Outcome = "saved" | "busy" | Phrase;

type Save = (fetchFn: FetchFn, base: string, token: string, id: string) => Promise<Job>;

/** One job: read, changed one save at a time, and shown as the server answers it. */
export function useJob(id: string) {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const reloadShop = usePos().data.reload;
  const [job, setJob] = useState<Job | null>(null);
  const [failed, setFailed] = useState<Phrase | null>(null);
  /** Why the step's main button could not go on; stays until something on the job changes. */
  const [alert, setAlert] = useState<Phrase | null>(null);
  const [toast, setToast] = useState<Phrase | null>(null);
  const [ask] = useState(requestCounter);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: Phrase) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const load = useCallback(async () => {
    if (!token || !id) return;
    const isNewest = ask();
    setFailed(null);
    try {
      const read = await fetchJob(fetch, API_BASE, token, id);
      if (isNewest()) setJob(read);
    } catch (e) {
      if (isNewest()) setFailed(jobTrouble(e));
    }
  }, [token, id, ask]);

  useEffect(() => {
    void load();
    // Prices and stock may have changed since the app opened.
    void reloadShop();
  }, [load, reloadShop]);

  /** `stock`: the save moves parts on or off the shelf, so the shop's counts are read again. */
  const save = async (what: Save, stock = false): Promise<Outcome> => {
    if (busy.current) return "busy";
    busy.current = true;
    // A read still on its way is older than this save.
    ask();
    try {
      setJob(await what(fetch, API_BASE, token, id));
      setAlert(null);
      setToast(null);
      if (stock) void reloadShop();
      return "saved";
    } catch (e) {
      // Refused: the job may have moved on another phone.
      if (e instanceof JobRefusal) void load();
      return jobTrouble(e);
    } finally {
      busy.current = false;
    }
  };

  return { id, token, job, failed, load, save, alert, setAlert, toast, showToast };
}

export type JobPage = ReturnType<typeof useJob>;

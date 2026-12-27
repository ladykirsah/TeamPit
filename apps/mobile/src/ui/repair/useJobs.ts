import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { API_BASE } from "@/lib/config";
import { newestOnly } from "@/lib/newestOnly";
import { fetchJobs, type JobCounts, type JobSummary, type JobTab } from "@/lib/repairApi";
import { useAuth } from "../AppProviders";

interface Board {
  jobs: JobSummary[];
  counts: JobCounts;
  at: number;
}

/**
 * The board for one tab; `all` is every job, for search. Read again each time
 * the page comes back into view, so a job moved on its own page has moved here too.
 */
export function useJobs(want: { tab: JobTab; all: boolean }) {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const [newest] = useState(newestOnly);
  const { tab, all } = want;

  const load = useCallback(() => {
    if (!token) return;
    const ask = async (): Promise<Board> => {
      const read = (t?: JobTab) => fetchJobs(fetch, API_BASE, token, { tab: t });
      if (all) return { ...(await read()), at: Date.now() };
      // The open list counts open jobs only; any single status counts every tab.
      const [list, count] = await Promise.all([read(tab), tab === "open" ? read("in") : null]);
      return { jobs: list.jobs, counts: (count ?? list).counts, at: Date.now() };
    };
    setFailed(false);
    void newest(ask, setBoard, () => setFailed(true));
  }, [token, tab, all, newest]);

  useFocusEffect(load);

  /** Before another list is asked for, so the old one never shows under the new tab. */
  const clear = () => setBoard(null);
  return { board, failed, load, clear };
}

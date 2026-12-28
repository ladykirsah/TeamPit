import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { API_BASE } from "@/lib/config";
import { newestOnly } from "@/lib/newestOnly";
import { fetchJobs, type JobCounts } from "@/lib/repairApi";

/** How many repair jobs sit at each step, read again each time หน้าหลัก comes back into view. */
export function useStageCounts(token: string | null) {
  const [counts, setCounts] = useState<JobCounts | null>(null);
  const [offline, setOffline] = useState(false);
  const [newest] = useState(newestOnly);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      void newest(
        // Any single status answers with every step's count, and the shortest list.
        () => fetchJobs(fetch, API_BASE, token, { tab: "in" }),
        (board) => {
          setCounts(board.counts);
          setOffline(false);
        },
        () => {
          setCounts(null);
          setOffline(true);
        },
      );
    }, [token, newest]),
  );

  return { counts, offline };
}

import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/config";
import { fetchStaffNames } from "@/lib/repairApi";
import { useAuth } from "../AppProviders";

/** Who can be put on a job; null while it loads. */
export function useStaffNames() {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    if (!token) return;
    setFailed(false);
    fetchStaffNames(fetch, API_BASE, token)
      .then(setPeople)
      .catch(() => setFailed(true));
  }, [token]);
  useEffect(load, [load]);
  return { people, failed, load };
}

export type StaffNames = ReturnType<typeof useStaffNames>;

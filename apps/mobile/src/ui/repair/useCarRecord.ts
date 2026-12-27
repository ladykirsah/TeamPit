import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { API_BASE } from "@/lib/config";
import { fetchCarDetail, type CarDetail } from "@/lib/customersApi";
import type { Job } from "@/lib/repairApi";
import { useAuth } from "../AppProviders";

/** What the shop knows of the job's car: its customer and past visits. */
export function useCarRecord(job: Job | null) {
  const auth = useAuth();
  const token = auth.status === "signed-in" ? auth.token : "";
  const [car, setCar] = useState<CarDetail | null>(null);
  const plate = job?.licensePlate ?? "";
  const province = job?.plateProvince ?? "";
  useFocusEffect(
    useCallback(() => {
      if (!token || !plate) return;
      let here = true;
      fetchCarDetail(fetch, API_BASE, token, plate, province).then(
        (read) => here && setCar(read),
        // Not read: ดูประวัติ stays open, and the car's own page says what is wrong.
        () => {},
      );
      return () => {
        here = false;
      };
    }, [token, plate, province]),
  );
  return car;
}

import { canonicalPlate } from "@l-shopee/core";
import type { BillState } from "./posBill";

/**
 * ทำบิล fills the customer in from the plate. What it filled belongs to THAT car: when the plate
 * changes it goes, and what staff typed stays (audit, 24 Dec 2026: the next car's bill carried the
 * last customer's name and phone).
 */
export interface CarFill {
  plate: string;
  province: string;
  /** Only the boxes that hold what the shop's records say, word for word. */
  boxes: Partial<Pick<BillState, "province" | "customerName" | "phones" | "car">>;
}

interface KnownCar {
  name: string | null;
  phones: string[];
  car: string | null;
}

const samePhones = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((p, i) => p === b[i]);

/** The bill with every empty box filled from the car's record, and which boxes now hold it. */
export function fillCar(
  b: BillState,
  plate: string,
  province: string,
  known: KnownCar | null,
): { bill: BillState; fill: CarFill } {
  const name = known?.name ?? "";
  const phones = known?.phones ?? [];
  const car = known?.car ?? "";
  const typedPhones = b.phones.some((p) => p.trim());
  const bill: BillState = {
    ...b,
    province: b.province.trim() ? b.province : province,
    customerName: b.customerName.trim() ? b.customerName : name,
    phones: typedPhones || phones.length === 0 ? b.phones : phones,
    car: b.car.trim() ? b.car : car,
  };
  const boxes: CarFill["boxes"] = {};
  if (!b.province.trim() && province) boxes.province = province;
  if (name && bill.customerName === name) boxes.customerName = name;
  if (phones.length > 0 && samePhones(bill.phones, phones)) boxes.phones = phones;
  if (car && bill.car === car) boxes.car = car;
  return { bill, fill: { plate, province, boxes } };
}

/** The bill without what the last car filled in; a box staff changed since stays as typed. */
export function clearCar(b: BillState, fill: CarFill): BillState {
  const { boxes } = fill;
  return {
    ...b,
    province: boxes.province !== undefined && b.province === boxes.province ? "" : b.province,
    customerName:
      boxes.customerName !== undefined && b.customerName === boxes.customerName
        ? ""
        : b.customerName,
    phones: boxes.phones && samePhones(b.phones, boxes.phones) ? [""] : b.phones,
    car: boxes.car !== undefined && b.car === boxes.car ? "" : b.car,
  };
}

/** Whether the bill is now for another car than the one that was filled in. */
export function otherCar(fill: CarFill | null, plate: string, province: string): boolean {
  if (!fill) return false;
  if (canonicalPlate(fill.plate) !== canonicalPlate(plate)) return true;
  // One plate can be two cars, in two provinces (plan 13.11).
  return province.trim() !== "" && province.trim() !== fill.province;
}

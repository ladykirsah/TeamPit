import type { DocView } from "@/ui/pos/BillDoc";
import type { BillShop } from "./billShop";
import { oldVisitLines, phonesOf } from "./customerPage";
import type { CarDetail, CarSale, OldLineView } from "./customersApi";
import type { PosLine } from "./posBill";

/**
 * ทำบิล keeps who took the cash at the end of the bill's note (buildBillSale); the paper prints it
 * on the payment line, as ผู้รับเงิน.
 */
function receiverIn(sale: CarSale): { receivedBy: string; note: string } {
  const notes = sale.notes ?? "";
  const kept = sale.paymentMethod === "cash" && /(?:^| · )รับเงินโดย ([^·]+)$/.exec(notes);
  return kept
    ? { receivedBy: kept[1]!.trim(), note: notes.slice(0, kept.index) }
    : { receivedBy: "", note: notes };
}

/**
 * พิมพ์ซ้ำ / ส่ง on a saved bill: the same paper ทำบิล printed, rebuilt from what the bill stored.
 * A bill with a buyer name was made for a mechanic (ทำบิล saves the name only then).
 */
export function reprintBill(
  sale: CarSale,
  customer: CarDetail["customer"],
  paper: { shop: BillShop; lang: "th" | "en" },
): DocView {
  // A line's discount is its share of the bill's discount (ทำบิล spreads it), so the paper shows
  // list prices and takes the bill's discount off once.
  const lines: PosLine[] = sale.lines.map((l, i) => ({
    key: `line-${i}`,
    kind: l.lineType === "service" ? "service" : "part",
    variantId: null,
    productId: null,
    productRef: l.productRef,
    name: l.description,
    photoKey: null,
    barcode: null,
    quantity: l.quantity,
    walkInSatang: l.unitPriceSatang,
    mechanicSatang: 0,
    priceSatang: l.unitPriceSatang,
    useMechanic: false,
    costSatang: 0,
    onHand: null,
  }));
  const { receivedBy, note } = receiverIn(sale);
  const mechanic = sale.buyerName?.trim() || null;
  return {
    kind: "bill",
    number: sale.saleNumber,
    at: sale.createdAt,
    print: { style: "receipt", lang: paper.lang, date: null },
    shop: paper.shop,
    paymentMethod:
      sale.paymentMethod === "cash" || sale.paymentMethod === "promptpay"
        ? sale.paymentMethod
        : null,
    receivedBy,
    bill: {
      doc: "bill",
      buyer: mechanic ? "mechanic" : "customer",
      plate: customer?.licensePlate ?? "",
      province: customer?.plateProvince ?? "",
      customerName: customer?.customerName ?? "",
      phones: phonesOf(customer?.phone ?? null),
      car: sale.vehicle?.trim() || customer?.carModel?.trim() || "",
      mileage: sale.mileageKm === null ? "" : sale.mileageKm.toLocaleString("en-US"),
      mechanicName: mechanic ?? "",
      lines,
      discount: { kind: "thb", value: String(sale.discountTotalSatang / 100) },
      note,
    },
  };
}

export interface OldVisitPaper {
  /** Null where the old bill wrote no amount or price: the paper leaves it empty, never ฿0. */
  lines: { name: string; code: string | null; amount: string | null; priceSatang: number | null }[];
  totalSatang: number | null;
}

/**
 * An old visit's lines as a bill. The total is the old bill's own ราคารวม, else the sum when every
 * line has a price; with a price missing there is no total, because it would be wrong.
 */
export function oldVisitPaper(all: readonly OldLineView[]): OldVisitPaper {
  const { items, total } = oldVisitLines(all);
  const priced = items.length > 0 && items.every((l) => l.priceSatang !== undefined);
  return {
    lines: items.map((l) => ({
      name: l.description.trim(),
      code: l.productRef?.trim() || null,
      amount: l.quantity ? [`×${l.quantity}`, l.unit].filter(Boolean).join(" ") : null,
      priceSatang: l.priceSatang ?? null,
    })),
    totalSatang:
      total?.priceSatang ?? (priced ? items.reduce((n, l) => n + l.priceSatang!, 0) : null),
  };
}

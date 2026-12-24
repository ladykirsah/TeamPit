import type { D1Database } from "@cloudflare/workers-types";
import {
  applyCoupon,
  defaultPaymentMethod,
  FLASH_TH_RATE_CARD,
  FLASH_TH_REMOTE_POSTCODES,
  isRemotePostcode,
  normalizeOrderStatus,
  normalizePaymentStatus,
  parsePaymentMethods,
  quoteShippingSatang,
  resolveEffectivePrice,
  shopKey,
  type PaymentStatus,
} from "@l-shopee/core";
import { getSession, guardMutation } from "@/lib/auth";
import {
  IDEMPOTENCY_REF_PATTERN,
  couponReasonThai,
  type CheckoutAddress,
  type CheckoutFailure,
  type CheckoutPaymentMethod,
  type CheckoutSuccess,
} from "@/lib/checkoutApi";
import { findOwnAddress, findSameAddress, hasOwnAddress } from "@/lib/addressBook";
import { airplusBankAccount, readBankAccount, type BankAccount } from "@/lib/bankAccount";
import type { CancelLedger } from "@/lib/codCancel";
import { CART_LINES_ERROR, MAX_CART_LINES, couponLinesOf } from "@/lib/couponCart";
import { flashShortError, unavailableError } from "@/lib/checkoutPhone";
import { baht } from "@/lib/format";
import { getCheckoutPricing, getCouponWithUsage, getDb, getEnv } from "@/lib/db";

/**
 * POST /api/checkout v2 — logged-in checkout: the session cookie is the ONLY source of customer
 * identity (never the body). Keeps every v1 guarantee: guardMutation first, idempotency-first
 * replay keyed on the client ref, server-side re-pricing (now campaign-aware via
 * resolveEffectivePrice), fail-closed stock check, ONE atomic D1 batch, stock deduction through
 * the shared StockLedger DO afterwards. New in v2: address book (saved id OR new address),
 * one-time name capture, coupon redemption, and guarded flash-sale stock caps.
 */

const GENERIC_ERROR = "เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่อีกครั้ง";

function trimmed(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

interface ParsedCheckout {
  idempotencyRef: string;
  name: string | null;
  addressId: string | null;
  address: CheckoutAddress | null;
  paymentMethod: CheckoutPaymentMethod;
  couponCode: string | null;
  /** the total on the button the customer pressed; null from a page opened before it was sent */
  expectedTotalSatang: number | null;
  /** deduped by variantId (qty summed) so per-variant stock/cap checks can't be split-bypassed.
   *  expectedPriceSatang = the price the customer saw (used only to refuse a silent overcharge). */
  lines: { variantId: string; qty: number; expectedPriceSatang?: number }[];
}

/** Validate the raw JSON body → a normalized ParsedCheckout, or a Thai error string. */
function parseBody(raw: unknown): ParsedCheckout | string {
  if (typeof raw !== "object" || raw === null) return "คำขอไม่ถูกต้อง";
  const b = raw as Record<string, unknown>;

  const ref = typeof b.idempotencyRef === "string" ? b.idempotencyRef : "";
  if (!IDEMPOTENCY_REF_PATTERN.test(ref))
    return "รหัสอ้างอิงคำสั่งซื้อไม่ถูกต้อง กรุณาโหลดหน้าชำระเงินใหม่";

  const name = trimmed(b.name);
  const couponCode = trimmed(b.couponCode);

  // Address: EITHER a saved-address id OR a full new address (validated like v1).
  const addressId = trimmed(b.addressId);
  let address: CheckoutAddress | null = null;
  if (!addressId) {
    const addr = (b.address ?? {}) as Record<string, unknown>;
    const recipientName = trimmed(addr.recipientName);
    const addrPhone = trimmed(addr.phone);
    const addressLine1 = trimmed(addr.addressLine1);
    const subdistrict = trimmed(addr.subdistrict);
    const district = trimmed(addr.district);
    const province = trimmed(addr.province);
    const postalCode = typeof addr.postalCode === "string" ? addr.postalCode.trim() : "";
    if (!recipientName || !addrPhone || !addressLine1 || !subdistrict || !district || !province)
      return "กรุณากรอกที่อยู่จัดส่งให้ครบทุกช่อง";
    if (!/^\d{5}$/.test(postalCode)) return "กรุณากรอกรหัสไปรษณีย์ 5 หลัก";
    address = {
      recipientName,
      phone: addrPhone,
      addressLine1,
      subdistrict,
      district,
      province,
      postalCode,
    };
  }

  const paymentMethod = b.paymentMethod;
  if (paymentMethod !== "promptpay" && paymentMethod !== "transfer" && paymentMethod !== "cod")
    return "กรุณาเลือกวิธีชำระเงิน";

  const rawLines = b.lines;
  if (!Array.isArray(rawLines) || rawLines.length < 1 || rawLines.length > MAX_CART_LINES)
    return CART_LINES_ERROR;
  const qtyByVariant = new Map<string, number>();
  const expectedByVariant = new Map<string, number>();
  for (const entry of rawLines) {
    const line = (entry ?? {}) as Record<string, unknown>;
    const variantId = trimmed(line.variantId);
    const qty = line.qty;
    if (!variantId || typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 99)
      return "จำนวนสินค้าไม่ถูกต้อง (1-99 ชิ้นต่อรายการ)";
    qtyByVariant.set(variantId, (qtyByVariant.get(variantId) ?? 0) + qty);
    if (typeof line.expectedPriceSatang === "number" && Number.isFinite(line.expectedPriceSatang))
      expectedByVariant.set(variantId, line.expectedPriceSatang);
  }
  const lines = [...qtyByVariant].map(([variantId, qty]) => ({
    variantId,
    qty,
    expectedPriceSatang: expectedByVariant.get(variantId),
  }));
  if (lines.some((l) => l.qty > 99)) return "จำนวนสินค้าไม่ถูกต้อง (1-99 ชิ้นต่อรายการ)";

  const total = b.expectedTotalSatang;
  const expectedTotalSatang = typeof total === "number" && Number.isFinite(total) ? total : null;

  return {
    idempotencyRef: ref,
    name,
    addressId,
    address,
    paymentMethod,
    couponCode,
    expectedTotalSatang,
    lines,
  };
}

/** An answer the page acts on: never a plain "try again". */
function refuse(body: CheckoutFailure): Response {
  return Response.json(body, { status: 409 });
}

interface PlacedOrder {
  id: string;
  grand: number;
  discount: number | null;
  shipping: number | null;
  createdAt: number | null;
  orderStatus: string | null;
  paymentStatus: string | null;
  addressId: string | null;
}

/**
 * The same order number sent again: a retry after a lost answer. The SAME order gets the first
 * one's answer, read from what was saved. A changed cart, address, coupon or way to pay is not that
 * order, so it is never answered with a success (bug hunt, 24 Dec 2026).
 */
async function replay(db: D1Database, body: ParsedCheckout, order: PlacedOrder): Promise<Response> {
  const ref = body.idempotencyRef;
  // A page opened before 24 Dec 2026 sends no total and keeps one order number until it is reloaded.
  const again =
    body.expectedTotalSatang == null
      ? "กรุณาโหลดหน้านี้ใหม่แล้วสั่งอีกครั้ง"
      : "กดสั่งซื้ออีกครั้ง";
  if (["cancelled", "expired"].includes(normalizeOrderStatus(order.orderStatus) ?? ""))
    return refuse({
      error: `คำสั่งซื้อ ${ref} ถูกยกเลิกแล้ว ${again}`,
      reason: "order_closed",
    });

  const [payment, stored, redemption, address] = await Promise.all([
    db
      .prepare(
        `SELECT promptpay_id AS promptpayId, bank_account AS bankAccount
         FROM payments WHERE sales_order_id = ? LIMIT 1`,
      )
      .bind(order.id)
      .first<{ promptpayId: string; bankAccount: string | null }>(),
    db
      .prepare(
        `SELECT product_variant_id AS variantId, quantity AS qty
         FROM sales_order_lines WHERE sales_order_id = ?`,
      )
      .bind(order.id)
      .all<{ variantId: string; qty: number }>(),
    db
      .prepare(
        `SELECT c.code AS code FROM coupon_redemptions r
         JOIN coupons c ON c.id = r.coupon_id WHERE r.sales_order_id = ? LIMIT 1`,
      )
      .bind(order.id)
      .first<{ code: string }>(),
    db
      .prepare(
        `SELECT recipient_name AS recipientName, phone, address_line1 AS addressLine1, subdistrict,
                district, province, postal_code AS postalCode
         FROM addresses WHERE id = ?`,
      )
      .bind(order.addressId)
      .first<CheckoutAddress>(),
  ]);
  const lines = stored.results ?? [];
  const bankAccount = readBankAccount(payment?.bankAccount ?? null);
  let paymentMethod: CheckoutPaymentMethod = !payment
    ? "cod"
    : bankAccount
      ? "transfer"
      : "promptpay";
  // A bank transfer ordered while the shop had no account saved is kept without one.
  if (paymentMethod === "promptpay" && body.paymentMethod === "transfer") {
    const { KV } = await getEnv();
    if (!(await airplusBankAccount(KV))) paymentMethod = "transfer";
  }

  const typed = body.address;
  const sameAddress = typed
    ? address != null &&
      (Object.keys(typed) as (keyof CheckoutAddress)[]).every((k) => typed[k] === address[k])
    : body.addressId === order.addressId;
  const sameLines =
    lines.length === body.lines.length &&
    body.lines.every((l) => lines.some((o) => o.variantId === l.variantId && o.qty === l.qty));
  const sameCoupon =
    (body.couponCode ?? "").toUpperCase() === (redemption?.code ?? "").toUpperCase();
  if (!sameLines || !sameAddress || !sameCoupon || paymentMethod !== body.paymentMethod)
    return refuse({
      error: `มีคำสั่งซื้อ ${ref} อยู่แล้ว ถ้าต้องการสั่งเพิ่ม ${again}`,
      reason: "order_exists",
      orderRef: ref,
    });

  // The first try may have stopped before the stock was taken. The keeper skips an order it has
  // already done. One the shop is working on, or that is paid, is never cancelled from here.
  const untouched =
    normalizeOrderStatus(order.orderStatus) === "new" &&
    ["pending", "cod"].includes(normalizePaymentStatus(order.paymentStatus) ?? "");
  const short = await takeStock(db, order.id, lines, untouched);
  if (short) return refuse({ error: short, reason: "order_closed" });

  const payload: CheckoutSuccess = {
    ref,
    orderId: order.id,
    paymentMethod,
    amountSatang: order.grand,
    shippingSatang: order.shipping ?? 0,
    promptpayId: payment?.promptpayId ? payment.promptpayId : null,
    bankAccount,
    itemCount: lines.reduce((sum, l) => sum + l.qty, 0),
    createdAt: order.createdAt ?? Date.now(),
    discountSatang: order.discount ?? 0,
    ...(redemption ? { couponCode: redemption.code } : {}),
  };
  return Response.json(payload);
}

/**
 * Take the order's stock through apps/api's StockLedger DO (idempotent on the order id). When
 * someone else took the last piece first, the order just made is cancelled through the shop's own
 * cancel, so stock, flash pieces and coupon come back, and the customer is told what ran short
 * (bug hunt, 24 Dec 2026: they used to be told the order went through). FAIL-OPEN by design: when
 * the ledger can't be reached, or won't cancel, the order stands and the owner's log says so.
 * In local `next dev` the cross-Worker binding is unresolvable → logged and skipped.
 */
async function takeStock(
  db: D1Database,
  orderId: string,
  lines: { variantId: string; qty: number }[],
  cancelIfShort: boolean,
): Promise<string | null> {
  try {
    const { STOCK_LEDGER } = await getEnv();
    if (!STOCK_LEDGER) {
      console.warn(`[checkout] stock deduction skipped — no STOCK_LEDGER binding (local dev?)`);
      return null;
    }
    const stub = STOCK_LEDGER.get(STOCK_LEDGER.idFromName("default")) as unknown as CancelLedger & {
      applyOnlineSale(
        orderId: string,
        lines: { productVariantId: string; quantity: number }[],
      ): Promise<{
        applied: boolean;
        duplicate: boolean;
        conflicts: { productVariantId: string; available: number }[];
      }>;
    };
    const result = await stub.applyOnlineSale(
      orderId,
      lines.map((l) => ({ productVariantId: l.variantId, quantity: l.qty })),
    );
    const short = result.conflicts[0];
    if (!short) return null;
    console.error(`[checkout] STOCK CONFLICT on order ${orderId}:`, result.conflicts);
    if (!cancelIfShort) return null;
    const cancelled = await stub.cancelOrder(
      orderId,
      { reason: "out_of_stock", note: "สินค้าหมดก่อนตัดสต็อก" },
      null,
    );
    if (!cancelled.ok) {
      console.error(`[checkout] short order ${orderId} NOT cancelled:`, cancelled.reason);
      return closedMeanwhile(db, orderId);
    }
    // Cancelled now, so a failed name lookup must not turn this into a success.
    const product = await db
      .prepare(
        `SELECT p.name AS name FROM product_variants v
         JOIN products p ON p.id = v.product_id WHERE v.id = ?`,
      )
      .bind(short.productVariantId)
      .first<{ name: string }>()
      .catch(() => null);
    return `สินค้าไม่พอ: ${product?.name ?? "สินค้า"} (เหลือ ${Math.max(0, short.available)} ชิ้น)`;
  } catch (err) {
    console.error(`[checkout] stock deduction failed for order ${orderId}`, err);
    return closedMeanwhile(db, orderId);
  }
}

/** A cancel whose answer was lost, or a second try's: a closed order is never told as a success. */
async function closedMeanwhile(db: D1Database, orderId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT order_status AS status FROM sales_orders WHERE id = ?")
    .bind(orderId)
    .first<{ status: string | null }>()
    .catch(() => null);
  return ["cancelled", "expired"].includes(normalizeOrderStatus(row?.status ?? null) ?? "")
    ? "สินค้าไม่พอ คำสั่งซื้อนี้ถูกยกเลิกแล้ว"
    : null;
}

/** Undo campaign sold_count increments after a mid-flight failure (best effort, logged loudly). */
async function compensateCampaignIncrements(
  db: D1Database,
  incremented: { id: string; qty: number }[],
): Promise<void> {
  for (const inc of incremented) {
    try {
      await db
        .prepare(`UPDATE campaign_prices SET sold_count = sold_count - ? WHERE id = ?`)
        .bind(inc.qty, inc.id)
        .run();
    } catch (err) {
      console.error(`[checkout] FAILED to compensate campaign_prices ${inc.id} by ${inc.qty}`, err);
    }
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const guarded = guardMutation(req);
    if (guarded) return guarded;

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return Response.json({ error: "คำขอไม่ถูกต้อง" }, { status: 400 });
    }
    const parsed = parseBody(raw);
    if (typeof parsed === "string") return Response.json({ error: parsed }, { status: 400 });
    const body = parsed;
    const ref = body.idempotencyRef;

    // 1) Login gate — the session is the ONLY customer identity (never the request body).
    const customer = await getSession();
    if (!customer)
      return Response.json(
        { error: "กรุณาเข้าสู่ระบบก่อนสั่งซื้อ", requiresLogin: true },
        { status: 401 },
      );

    const db = await getDb();

    // 2) Idempotency FIRST: same ref → same order, same payload, no second insert. Scoped to
    //    this customer so a foreign ref can never leak another customer's order details.
    const existing = await db
      .prepare(
        `SELECT id, grand_total_satang AS grand, discount_total_satang AS discount,
                shipping_fee_satang AS shipping, order_created_at AS createdAt,
                order_status AS orderStatus, payment_status AS paymentStatus,
                shipping_address_id AS addressId
         FROM sales_orders
         WHERE channel = 'airplus' AND external_order_id = ? AND storefront_customer_id = ?`,
      )
      .bind(ref, customer.id)
      .first<PlacedOrder>();
    if (existing) return await replay(db, body, existing);

    const now = Date.now();

    // 3) One-time name capture: '' means "not captured yet" — require it, set it, never overwrite.
    let buyerName = customer.name;
    if (buyerName === "") {
      if (!body.name) return Response.json({ error: "กรุณากรอกชื่อ-นามสกุล" }, { status: 400 });
      buyerName = body.name;
      await db
        .prepare(
          `UPDATE storefront_customers SET name = ?, updated_at = ? WHERE id = ? AND name = ''`,
        )
        .bind(buyerName, now, customer.id)
        .run();
    }

    // 4) Address: a saved id (must be OWNED by this customer) or a new address to save.
    let shippingAddressId: string;
    let shippingPostcode: string;
    let addressInsert: ReturnType<D1Database["prepare"]> | null = null;
    if (body.addressId) {
      // Own, visible addresses only: a removed one can't be picked again.
      const owned = await findOwnAddress(db, customer.id, body.addressId);
      if (!owned)
        return Response.json(
          { error: "ไม่พบที่อยู่ที่เลือก กรุณาเลือกที่อยู่ใหม่" },
          { status: 400 },
        );
      shippingAddressId = owned.id;
      shippingPostcode = owned.postalCode;
    } else {
      const a = body.address;
      if (!a)
        return Response.json({ error: "กรุณากรอกที่อยู่จัดส่งให้ครบทุกช่อง" }, { status: 400 });
      // Typed again after a refused try: the one already in the address book, not a second copy.
      const same = await findSameAddress(db, customer.id, a);
      const hasAny = same !== null || (await hasOwnAddress(db, customer.id));
      shippingAddressId = same ?? crypto.randomUUID();
      shippingPostcode = a.postalCode;
      addressInsert = db
        .prepare(
          `INSERT INTO addresses (id, storefront_customer_id, recipient_name, phone, address_line1,
             subdistrict, district, province, postal_code, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          shippingAddressId,
          customer.id,
          a.recipientName,
          a.phone,
          a.addressLine1,
          a.subdistrict,
          a.district,
          a.province,
          a.postalCode,
          hasAny ? 0 : 1, // first address becomes the default
          now,
        );
      if (same) addressInsert = null;
    }

    // 5) Re-price EVERY line server-side, campaign-aware (never trust the client).
    const pricing = await getCheckoutPricing(
      db,
      body.lines.map((l) => l.variantId),
      now,
    );
    const priced: {
      variantId: string;
      qty: number;
      name: string;
      priceSatang: number;
      costSatang: number;
      /** set ONLY when the effective price came from a live campaign (cap accounting) */
      campaignPriceId: string | null;
      weightGrams: number;
      widthMm: number | null;
      lengthMm: number | null;
      heightMm: number | null;
      productId: string;
      brandId: string | null;
      categoryId: string | null;
      carModelIds: string[];
    }[] = [];
    let priceChanged = false;
    for (const line of body.lines) {
      const row = pricing.get(line.variantId);
      if (!row) {
        // Paused or removed: say which one (bug hunt 15 Nov 2026), even though it is not for sale.
        const gone = await db
          .prepare(
            `SELECT p.name AS name FROM product_variants v
             JOIN products p ON p.id = v.product_id WHERE v.id = ?`,
          )
          .bind(line.variantId)
          .first<{ name: string }>();
        return Response.json({ error: unavailableError(gone?.name ?? null) }, { status: 400 });
      }
      if (row.priceSatang <= 0)
        return Response.json({ error: `สินค้ายังไม่เปิดขายออนไลน์: ${row.name}` }, { status: 400 });
      // Fail closed like the POS — never oversell.
      if (line.qty > row.onHand)
        return Response.json(
          { error: `สินค้าไม่พอ: ${row.name} (เหลือ ${row.onHand} ชิ้น)` },
          { status: 400 },
        );
      const eff = resolveEffectivePrice(row.priceSatang, row.campaign, now);
      // More than the flash sale has left at its price: say how many, so the amount can be lowered
      // (bug hunt 15 Nov 2026: the cap guard below answered "try again", which never could work).
      const flashLeft =
        eff.onSale && row.campaign?.stockCap != null
          ? row.campaign.stockCap - row.campaign.soldCount
          : null;
      if (flashLeft != null && line.qty > flashLeft)
        return Response.json({ error: flashShortError(row.name, flashLeft) }, { status: 409 });
      // The customer must never be charged more than the price they saw without re-confirming: if a
      // shown price no longer matches (e.g. a flash price lapsed in-cart), flag it and bail below.
      if (line.expectedPriceSatang != null && line.expectedPriceSatang !== eff.priceSatang)
        priceChanged = true;
      priced.push({
        variantId: line.variantId,
        qty: line.qty,
        name: row.name,
        priceSatang: eff.priceSatang,
        costSatang: row.costSatang,
        campaignPriceId: eff.onSale ? row.campaignPriceId : null,
        weightGrams: row.weightGrams,
        widthMm: row.widthMm,
        lengthMm: row.lengthMm,
        heightMm: row.heightMm,
        productId: row.productId,
        brandId: row.brandId,
        categoryId: row.categoryId,
        carModelIds: row.carModelIds,
      });
    }

    // A shown price no longer matches — return the new prices and let the customer re-confirm the
    // updated total. No order, no reservations, no coupon write happened yet, so this is side-effect
    // free.
    if (priceChanged)
      return Response.json(
        {
          error: "ราคาสินค้ามีการเปลี่ยนแปลง กรุณาตรวจสอบยอดรวมแล้วยืนยันอีกครั้ง",
          reason: "prices_changed",
          lines: priced.map((p) => ({ variantId: p.variantId, priceSatang: p.priceSatang })),
        },
        { status: 409 },
      );

    const subtotal = priced.reduce((sum, p) => sum + p.priceSatang * p.qty, 0);
    const itemCount = priced.reduce((sum, p) => sum + p.qty, 0);

    // 6) Shipping fee — computed server-side from parcel weight/dims × destination,
    //    never trusted from the client (same rule as pricing). A pass-through the
    //    customer pays: it lands in grand_total but NOT in sales_satang or profit.
    const isRemote = isRemotePostcode(shippingPostcode, FLASH_TH_REMOTE_POSTCODES);
    const shipping = quoteShippingSatang(
      priced.map((p) => ({
        weightGrams: p.weightGrams,
        dims: { widthMm: p.widthMm, lengthMm: p.lengthMm, heightMm: p.heightMm },
        qty: p.qty,
      })),
      isRemote,
      FLASH_TH_RATE_CARD,
    );

    // 6b) Coupon (optional) — checked against the EFFECTIVE prices, before any state changes. It
    //     never cuts a แฟลชเซล price; ส่งฟรี / ลดค่าส่ง cut the shipping fee instead; ใช้กับ narrows
    //     it to a brand / category / car model / picked products; ลูกค้าใหม่ is held by sign-up date.
    let coupon: {
      id: string;
      code: string;
      maxUses: number | null;
      maxUsesPerCustomer: number;
    } | null = null;
    let discount = 0;
    if (body.couponCode) {
      const found = await getCouponWithUsage(db, body.couponCode, customer.id);
      if (!found)
        return Response.json({ error: couponReasonThai("not_found", 0) }, { status: 400 });
      const out = applyCoupon(
        found.coupon,
        couponLinesOf(priced.map((p) => ({ ...p, onFlashSale: p.campaignPriceId != null }))),
        shipping,
        now,
        found.usage,
        found.holder,
      );
      if (!out.ok)
        return Response.json(
          { error: couponReasonThai(out.reason, found.coupon.minSubtotalSatang) },
          { status: 400 },
        );
      coupon = {
        id: found.coupon.id,
        code: found.coupon.code,
        maxUses: found.coupon.maxUses,
        maxUsesPerCustomer: found.coupon.maxUsesPerCustomer,
      };
      discount = out.discountSatang;
    }
    const grand = subtotal - discount + shipping;
    const profit =
      priced.reduce((sum, p) => sum + (p.priceSatang - p.costSatang) * p.qty, 0) - discount;

    // 6c) Never more than the total on the button (bug hunt, 24 Dec 2026): a shipping fee the page
    //     could not show, or a coupon worth less by now, is shown first. Nothing is saved yet.
    if (body.expectedTotalSatang != null && grand > body.expectedTotalSatang)
      return refuse({
        error: `ยอดรวมเปลี่ยนเป็น ${baht(grand)} กรุณาตรวจสอบแล้วยืนยันอีกครั้ง`,
        reason: "total_changed",
        subtotalSatang: subtotal,
        discountSatang: discount,
        shippingSatang: shipping,
        isRemote,
      });

    // 7) Default PromptPay target from shop settings (same KV the POS/admin uses).
    let promptpayId: string | null = null;
    // Plan 8.7: a โอนเข้าบัญชีร้าน order is told which account to pay into, and keeps it.
    let bankAccount: BankAccount | null = null;
    if (body.paymentMethod !== "cod") {
      const { KV } = await getEnv();
      // AirPlus's OWN account — Den Air Service takes money into a different one, so this must
      // never fall back to the workshop's profile.
      const methods = parsePaymentMethods(await KV.get(shopKey("airplus", "paymentMethods")));
      promptpayId = defaultPaymentMethod(methods)?.promptpayId ?? null;
      if (body.paymentMethod === "transfer") bankAccount = await airplusBankAccount(KV);
    }

    // 8) Flash-sale caps BEFORE the main batch: guarded increments that can never exceed
    //    stock_cap (D1 serializes writes → race-free). Any failure compensates prior increments.
    const incremented: { id: string; qty: number }[] = [];
    for (const p of priced) {
      if (!p.campaignPriceId) continue;
      const res = await db
        .prepare(
          `UPDATE campaign_prices SET sold_count = sold_count + ?
           WHERE id = ? AND (stock_cap IS NULL OR sold_count + ? <= stock_cap)`,
        )
        .bind(p.qty, p.campaignPriceId, p.qty)
        .run()
        .catch(async (err: unknown) => {
          await compensateCampaignIncrements(db, incremented);
          throw err;
        });
      if (!res.meta.changes) {
        await compensateCampaignIncrements(db, incremented);
        return Response.json(
          { error: "สินค้าแฟลชเซลถูกจองเต็มแล้ว กรุณาลองใหม่อีกครั้ง" },
          { status: 409 },
        );
      }
      incremented.push({ id: p.campaignPriceId, qty: p.qty });
    }

    const orderId = crypto.randomUUID();

    // 9) (Address +) order + coupon use + lines (+ payment) in ONE atomic D1 batch.
    // English constants, matching packages/core/src/orderStatus.ts. These used to be the Thai
    // literals migration 0069 exists to retire, so every new order landed pre-0069 no matter how
    // many times the migration ran. Readers normalize either language (core/legacyStatus), so the
    // deploy and the migration no longer have to be sequenced.
    const paymentStatus: PaymentStatus = body.paymentMethod === "cod" ? "cod" : "pending";
    const statements = [
      ...(addressInsert ? [addressInsert] : []),
      db
        .prepare(
          // shipping_auto_satang and shipping_fee_satang are the same number here, and that is not
          // redundancy: the first is what our rate card QUOTED, the second is what we CHARGED. They
          // are equal on a normal order and diverge the moment the owner absorbs part of a heavy
          // parcel's fee. The quote has to be written now or it is gone — sales_order_lines keeps no
          // weight and no dimensions, so nothing downstream can recompute it.
          `INSERT INTO sales_orders (id, channel, external_order_id, order_status, payment_status,
             subtotal_satang, discount_total_satang, tax_total_satang, fee_total_satang,
             shipping_fee_satang, shipping_auto_satang, grand_total_satang, order_created_at,
             imported_at, import_source, buyer_username, sales_satang, fee_bp, profit_satang,
             storefront_customer_id, shipping_address_id)
           VALUES (?, 'airplus', ?, 'new', ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, 'api', ?, ?, 0, ?, ?, ?)`,
        )
        .bind(
          orderId,
          ref,
          paymentStatus,
          subtotal,
          discount,
          shipping,
          shipping,
          grand,
          now,
          now,
          buyerName,
          subtotal,
          profit,
          customer.id,
          shippingAddressId,
        ),
      // The coupon use, after the order it points at (bug hunt, 24 Dec 2026: written before it, the
      // database refused every coupon order). Its limits are counted again inside this one write;
      // past a limit the order id is NULL, which the table refuses, so nothing at all is saved.
      ...(coupon
        ? [
            db
              .prepare(
                `INSERT INTO coupon_redemptions
                   (id, coupon_id, customer_id, sales_order_id, amount_discounted_satang, created_at)
                 SELECT ?1, ?2, ?3,
                   CASE WHEN (?7 IS NULL
                          OR (SELECT COUNT(*) FROM coupon_redemptions WHERE coupon_id = ?2) < ?7)
                         AND (SELECT COUNT(*) FROM coupon_redemptions
                              WHERE coupon_id = ?2 AND customer_id = ?3) < ?8
                        THEN ?4 END,
                   ?5, ?6`,
              )
              .bind(
                crypto.randomUUID(),
                coupon.id,
                customer.id,
                orderId,
                discount,
                now,
                coupon.maxUses,
                coupon.maxUsesPerCustomer,
              ),
          ]
        : []),
      ...priced.map((p) =>
        db
          .prepare(
            `INSERT INTO sales_order_lines (id, sales_order_id, product_variant_id, quantity,
               unit_price_satang, unit_cost_satang, line_total_satang, created_at, campaign_price_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            orderId,
            p.variantId,
            p.qty,
            p.priceSatang,
            p.costSatang,
            p.priceSatang * p.qty,
            now,
            // The flash-sale slot it took, so a cancel or an expiry can give it back (0102).
            p.campaignPriceId,
          ),
      ),
      // Opening entry for the order timeline that admin /orders/:id renders. It goes in this batch
      // on purpose: an order that exists with no history would render a blank timeline, and this
      // route bypasses the API's audit wrapper entirely (it writes to D1 directly), so nothing else
      // would record the creation. actor_email is null — the customer placed it, not a staff member.
      db
        .prepare(
          `INSERT INTO order_status_history
             (id, order_id, order_status, payment_status, event, actor_email, note, created_at)
           VALUES (?, ?, ?, ?, 'created', NULL, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          orderId,
          "new",
          paymentStatus,
          `placed via storefront checkout (${body.paymentMethod === "cod" ? "COD" : "transfer"})`,
          now,
        ),
    ];
    if (body.paymentMethod !== "cod") {
      statements.push(
        db
          .prepare(
            `INSERT INTO payments (id, method_label, promptpay_id, amount_satang, status,
               created_at, sales_order_id, bank_account)
             VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            `AirPlus ${ref}`,
            promptpayId ?? "",
            grand,
            now,
            orderId,
            bankAccount ? JSON.stringify(bankAccount) : null,
          ),
      );
    }
    try {
      await db.batch(statements);
    } catch (err) {
      // The order didn't happen: give the flash-sale pieces back before answering.
      await compensateCampaignIncrements(db, incremented);
      if (String(err).includes("constraint failed: coupon_redemptions."))
        return Response.json({ error: "คูปองถูกใช้ครบจำนวนแล้ว" }, { status: 409 });
      throw err;
    }

    // 10) Take the stock through the shared ledger DO (idempotent on orderId; fail-open — above).
    const short = await takeStock(
      db,
      orderId,
      priced.map((p) => ({ variantId: p.variantId, qty: p.qty })),
      true,
    );
    if (short) return refuse({ error: short, reason: "order_closed" });

    const payload: CheckoutSuccess = {
      ref,
      orderId,
      paymentMethod: body.paymentMethod,
      amountSatang: grand,
      shippingSatang: shipping,
      promptpayId,
      bankAccount,
      itemCount,
      createdAt: now,
      discountSatang: discount,
      ...(coupon ? { couponCode: coupon.code } : {}),
    };
    return Response.json(payload);
  } catch (err) {
    console.error("POST /api/checkout failed", err);
    return Response.json({ error: GENERIC_ERROR }, { status: 500 });
  }
}

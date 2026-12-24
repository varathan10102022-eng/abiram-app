import "server-only";
import { db } from "./db";
import { toNumber } from "./format";
import { fromYmd, todayYmd } from "./purchases";

/**
 * Owner's money view, for this month (default), today, this week or a chosen date range:
 * - sales invoiced (bills made for customers, cancelled ones left out),
 * - money collected from customers (receipts),
 * - purchase bills received from vendors, and
 * - money paid to vendors against them,
 * for the whole business and per showroom. All days are Indian calendar days.
 */

export type MoneyPeriod = "today" | "week" | "month" | "range";
export const PERIOD_LABEL: Record<MoneyPeriod, string> = { today: "Today so far", week: "This week", month: "This month", range: "Custom range" };

const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(fromYmd(s).getTime());
const addDays = (ymd: string, n: number) => new Date(fromYmd(ymd).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Reads ?period=…&from=…&to=… (defaults to this month). Weeks start on Monday. */
export function parseMoneyPeriod(sp: Record<string, string | string[] | undefined>) {
  const today = todayYmd();
  const asked = typeof sp.period === "string" ? sp.period : "";
  const period: MoneyPeriod = asked === "today" || asked === "week" || asked === "range" ? asked : "month";
  if (period === "week") {
    const dow = (fromYmd(today).getUTCDay() + 6) % 7; // Monday = 0
    return { period, from: addDays(today, -dow), to: today };
  }
  if (period === "range") {
    let from = isYmd(sp.from) ? sp.from : `${today.slice(0, 8)}01`;
    let to = isYmd(sp.to) ? sp.to : today;
    if (to > today) to = today;
    if (from > to) [from, to] = [to, from];
    return { period, from, to };
  }
  if (period === "today") return { period, from: today, to: today };
  return { period: "month" as const, from: `${today.slice(0, 8)}01`, to: today };
}

type Box = {
  invoiced: number; invoices: number; toCollect: number; // sales billed to customers, and what's still due on them
  collected: number; receipts: number; collectedBy: Record<string, number>; // money received from customers
  billed: number; bills: number; toPay: number; // purchase bills from vendors, and what's still unpaid on them
  gst: number; gstInvoices: number; // GST inside the tax invoices made in the period (goes to the government)
  spent: number; vendorPayments: number; spentBy: Record<string, number>; // money paid to vendors
};
const box = (): Box => ({ invoiced: 0, invoices: 0, toCollect: 0, collected: 0, receipts: 0, collectedBy: {}, billed: 0, bills: 0, toPay: 0, gst: 0, gstInvoices: 0, spent: 0, vendorPayments: 0, spentBy: {} });

export async function getMoneySummary(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${addDays(to, 1)}T00:00:00+05:30`);
  const [branches, sales, receipts, bills, allocations] = await Promise.all([
    // Every showroom, "opening soon" ones too: their fit-out bills count.
    db.branch.findMany({ orderBy: [{ opened: "desc" }, { name: "asc" }], select: { id: true, name: true, opened: true } }),
    db.booking.findMany({
      where: { createdAt: { gte: start, lt: end }, status: { not: "CANCELLED" } },
      select: { branchId: true, agreedAmount: true, balanceDue: true, gstPercent: true },
    }),
    // Receipts carry a time: the Indian day starts at 00:00 +05:30.
    db.payment.findMany({
      where: { receivedAt: { gte: start, lt: end } },
      select: { amount: true, method: true, booking: { select: { branchId: true } } },
    }),
    db.purchaseBill.findMany({ where: { billDate: { gte: fromYmd(from), lte: fromYmd(to) } }, select: { branchId: true, amount: true, paid: true } }),
    // Vendor payments are split over bills; each bill belongs to a showroom (or the factory / head office).
    db.vendorPaymentAllocation.findMany({
      where: { payment: { paidOn: { gte: fromYmd(from), lte: fromYmd(to) } } },
      select: { amount: true, paymentId: true, payment: { select: { method: true } }, bill: { select: { branchId: true } } },
    }),
  ]);

  const HQ = "HQ";
  const boxes = new Map<string, Box>([...branches.map((b) => [b.id, box()] as const), [HQ, box()]]);
  const total = box();

  const boxOf = (id: string) => boxes.get(id) ?? boxes.set(id, box()).get(id)!;

  for (const s of sales) {
    for (const b of [boxOf(s.branchId), total]) {
      b.invoiced += toNumber(s.agreedAmount);
      b.invoices += 1;
      b.toCollect += toNumber(s.balanceDue);
      if (s.gstPercent > 0) {
        // The invoice total already includes GST: total = rates × (1 + rate/100), so the tax part is total × rate / (100 + rate).
        const tax = Math.round(((toNumber(s.agreedAmount) * s.gstPercent) / (100 + s.gstPercent)) * 100) / 100;
        b.gst += tax;
        b.gstInvoices += 1;
      }
    }
  }
  for (const p of bills) {
    for (const b of [boxOf(p.branchId ?? HQ), total]) {
      b.billed += toNumber(p.amount);
      b.bills += 1;
      b.toPay += Math.max(0, toNumber(p.amount) - toNumber(p.paid));
    }
  }

  for (const r of receipts) {
    const amt = toNumber(r.amount);
    for (const b of [boxes.get(r.booking.branchId) ?? boxes.set(r.booking.branchId, box()).get(r.booking.branchId)!, total]) {
      b.collected += amt;
      b.receipts += 1;
      b.collectedBy[r.method] = (b.collectedBy[r.method] ?? 0) + amt;
    }
  }

  const seen = new Map<string, Set<string>>(); // payments counted once per card
  for (const a of allocations) {
    const amt = toNumber(a.amount);
    const key = a.bill.branchId ?? HQ;
    for (const [k, b] of [[key, boxes.get(key) ?? boxes.set(key, box()).get(key)!], ["TOTAL", total]] as const) {
      b.spent += amt;
      b.spentBy[a.payment.method] = (b.spentBy[a.payment.method] ?? 0) + amt;
      const s = seen.get(k) ?? seen.set(k, new Set()).get(k)!;
      if (!s.has(a.paymentId)) {
        s.add(a.paymentId);
        b.vendorPayments += 1;
      }
    }
  }

  const cards = branches.map((b) => ({ id: b.id, name: b.name, opened: b.opened, ...boxes.get(b.id)! }));
  const hq = boxes.get(HQ)!;
  return { cards, hq: hq.spent > 0 || hq.billed > 0 ? { id: HQ, name: "Factory / head office", opened: true, ...hq } : null, total };
}

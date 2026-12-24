import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";
import type { PaymentMethodName } from "./payment-methods";

// Bill and payment dates are calendar dates (no time): stored as midnight UTC, shown in UTC.
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const fromYmd = (s: string) => new Date(`${s}T00:00:00Z`);
export const todayYmd = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const showDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

export type BillStatus = "PAID" | "PARTLY_PAID" | "UNPAID";
export const STATUS_LABEL: Record<BillStatus, string> = { PAID: "Paid", PARTLY_PAID: "Partly paid", UNPAID: "Not paid" };

export function billState(amount: number, paid: number, dueDate: Date | null) {
  const balance = Math.round((amount - paid) * 100) / 100;
  const status: BillStatus = balance <= 0 ? "PAID" : paid > 0 ? "PARTLY_PAID" : "UNPAID";
  const overdue = balance > 0 && dueDate !== null && ymd(dueDate) < todayYmd();
  return { balance: Math.max(0, balance), status, overdue };
}

// ───────────────────────── The purchases list ─────────────────────────

export type PurchaseFilters = {
  month: string | null; // "2026-12", or null for all months
  branch: string | null; // a showroom id, "HQ" for factory / head office, null for all
  status: BillStatus | "OPEN" | "OVERDUE" | null;
  vendorId: string | null;
};

export function parsePurchaseFilters(sp: Record<string, string | string[] | undefined>): PurchaseFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  // No month in the link = this month; "all" (or the month box left empty) = every month.
  const month = one("month") === "all" || sp.month === "" ? null : /^\d{4}-(0[1-9]|1[0-2])$/.test(one("month")) ? one("month") : todayYmd().slice(0, 7);
  const statuses = ["PAID", "PARTLY_PAID", "UNPAID", "OPEN", "OVERDUE"];
  return {
    month,
    branch: one("branch") || null,
    status: statuses.includes(one("status")) ? (one("status") as PurchaseFilters["status"]) : null,
    vendorId: one("vendor") || null,
  };
}

const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { gte: fromYmd(`${month}-01`), lt: fromYmd(`${next}-01`) };
};

export async function getPurchases(f: PurchaseFilters) {
  const where: Prisma.PurchaseBillWhereInput = {
    ...(f.month ? { billDate: monthRange(f.month) } : {}),
    ...(f.branch === "HQ" ? { branchId: null } : f.branch ? { branchId: f.branch } : {}),
    ...(f.vendorId ? { vendorId: f.vendorId } : {}),
  };
  const bills = await db.purchaseBill.findMany({
    where,
    orderBy: [{ billDate: "desc" }, { createdAt: "desc" }],
    include: { vendor: { select: { id: true, name: true } }, branch: { select: { name: true } }, createdBy: { select: { name: true } } },
  });
  const rows = bills
    .map((b) => {
      const amount = toNumber(b.amount);
      const paid = toNumber(b.paid);
      return {
        id: b.id,
        vendorId: b.vendor.id,
        vendor: b.vendor.name,
        billNo: b.billNo,
        billDate: b.billDate,
        dueDate: b.dueDate,
        amount,
        paid,
        ...billState(amount, paid, b.dueDate),
        branch: b.branch?.name ?? "Factory / head office",
        note: b.note ?? "",
        photoUrl: b.photoUrl,
        by: b.createdBy.name,
      };
    })
    .filter((r) =>
      !f.status ? true
      : f.status === "OPEN" ? r.balance > 0
      : f.status === "OVERDUE" ? r.overdue
      : r.status === f.status,
    );

  // Shop-wide picture, whatever the filters: what's still owed and what's late.
  const open = await db.purchaseBill.findMany({ where: { paid: { lt: db.purchaseBill.fields.amount } }, select: { amount: true, paid: true, dueDate: true } });
  let owed = 0;
  let overdue = 0;
  for (const b of open) {
    const s = billState(toNumber(b.amount), toNumber(b.paid), b.dueDate);
    owed += s.balance;
    if (s.overdue) overdue += s.balance;
  }
  const paidOut = f.month
    ? toNumber((await db.vendorPayment.aggregate({ where: { paidOn: monthRange(f.month) }, _sum: { amount: true } }))._sum.amount ?? 0)
    : null;

  return {
    rows,
    billed: rows.reduce((s, r) => s + r.amount, 0),
    balance: rows.reduce((s, r) => s + r.balance, 0),
    owed,
    overdue,
    paidOut,
  };
}
export type PurchaseRow = Awaited<ReturnType<typeof getPurchases>>["rows"][number];

// ───────────────────────── Vendors ─────────────────────────

export async function getVendors() {
  const vendors = await db.vendor.findMany({
    orderBy: { name: "asc" },
    include: { bills: { select: { amount: true, paid: true, dueDate: true } } },
  });
  return vendors.map((v) => {
    let billed = 0, paid = 0, overdue = 0, open = 0;
    for (const b of v.bills) {
      const a = toNumber(b.amount), p = toNumber(b.paid);
      billed += a;
      paid += p;
      const s = billState(a, p, b.dueDate);
      if (s.balance > 0) open++;
      if (s.overdue) overdue += s.balance;
    }
    return { id: v.id, name: v.name, phone: v.phone ?? "", bills: v.bills.length, open, billed, paid, balance: Math.max(0, billed - paid), overdue };
  });
}

/** One vendor: details, bills, payments and a running balance (bills add, payments take away). */
export async function getVendorLedger(id: string) {
  const v = await db.vendor.findUnique({
    where: { id },
    include: {
      bills: {
        orderBy: [{ billDate: "asc" }, { createdAt: "asc" }],
        include: { branch: { select: { name: true } } },
      },
      payments: {
        orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }],
        include: { recordedBy: { select: { name: true } }, allocations: { include: { bill: { select: { billNo: true } } } } },
      },
    },
  });
  if (!v) return null;

  const bills = v.bills.map((b) => {
    const amount = toNumber(b.amount), paid = toNumber(b.paid);
    return {
      id: b.id, billNo: b.billNo, billDate: b.billDate, dueDate: b.dueDate, amount, paid, ...billState(amount, paid, b.dueDate),
      branchId: b.branchId, branch: b.branch?.name ?? "Factory / head office", note: b.note ?? "", photoUrl: b.photoUrl,
    };
  });
  const payments = v.payments.map((p) => ({
    id: p.id, paidOn: p.paidOn, amount: toNumber(p.amount), method: p.method as PaymentMethodName, reference: p.reference ?? "",
    note: p.note ?? "", by: p.recordedBy.name,
    against: p.allocations.map((a) => ({ billNo: a.bill.billNo, amount: toNumber(a.amount) })),
  }));

  type Entry = { key: string; date: Date; kind: "bill" | "payment"; text: string; debit: number; credit: number; balance: number };
  const entries: Entry[] = [
    ...bills.map((b) => ({ key: `b${b.id}`, date: b.billDate, kind: "bill" as const, text: `Bill ${b.billNo}`, debit: b.amount, credit: 0, balance: 0 })),
    ...payments.map((p) => ({
      key: `p${p.id}`, date: p.paidOn, kind: "payment" as const,
      text: `Paid${p.against.length ? ` — ${p.against.map((a) => a.billNo).join(", ")}` : ""}`, debit: 0, credit: p.amount, balance: 0,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || (a.kind === "bill" ? -1 : 1));
  let running = 0;
  for (const e of entries) {
    running = Math.round((running + e.debit - e.credit) * 100) / 100;
    e.balance = running;
  }

  const billed = bills.reduce((s, b) => s + b.amount, 0);
  const paid = bills.reduce((s, b) => s + b.paid, 0);
  return {
    vendor: { id: v.id, name: v.name, phone: v.phone ?? "", address: v.address ?? "", notes: v.notes ?? "" },
    bills: [...bills].reverse(),
    payments: [...payments].reverse(),
    entries: entries.reverse(),
    billed,
    paid,
    balance: Math.max(0, Math.round((billed - paid) * 100) / 100),
    overdue: bills.reduce((s, b) => s + (b.overdue ? b.balance : 0), 0),
  };
}
export type VendorLedger = NonNullable<Awaited<ReturnType<typeof getVendorLedger>>>;

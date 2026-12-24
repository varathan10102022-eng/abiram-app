import "server-only";
import { db } from "./db";
import { toNumber } from "./format";
import { PAYMENT_METHODS, type PaymentMethodName } from "./payment-methods";

export type PaymentFilters = { month: string; branchId: string | null; method: PaymentMethodName | null };

const istMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);

/** Reads ?month=2026-12&branch=…&method=UPI, falling back to this month, all showrooms, all methods. */
export function parsePaymentFilters(sp: Record<string, string | string[] | undefined>): PaymentFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one("month")) ? one("month") : istMonth();
  const method = (PAYMENT_METHODS as readonly string[]).includes(one("method")) ? (one("method") as PaymentMethodName) : null;
  return { month, branchId: one("branch") || null, method };
}

/** Every payment received in a month (Indian time), newest first, with totals by method and by showroom. */
export async function getPaymentsReport(f: PaymentFilters) {
  const [y, m] = f.month.split("-").map(Number);
  const from = new Date(`${f.month}-01T00:00:00+05:30`);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const to = new Date(`${next}-01T00:00:00+05:30`);

  const payments = await db.payment.findMany({
    where: {
      receivedAt: { gte: from, lt: to },
      ...(f.method ? { method: f.method } : {}),
      ...(f.branchId ? { booking: { branchId: f.branchId } } : {}),
    },
    orderBy: { receivedAt: "desc" },
    include: {
      receivedBy: { select: { name: true } },
      booking: {
        select: {
          id: true, invoiceNo: true, bookingNo: true, status: true,
          branch: { select: { id: true, name: true } },
          customer: { select: { name: true, mobile: true } },
        },
      },
    },
  });

  const rows = payments.map((p) => ({
    id: p.id,
    receiptNo: p.receiptNo,
    at: p.receivedAt,
    amount: toNumber(p.amount),
    method: p.method as PaymentMethodName,
    reference: p.reference ?? "",
    note: p.note ?? "",
    by: p.receivedBy.name,
    saleId: p.booking.id,
    invoiceNo: p.booking.invoiceNo ?? p.booking.bookingNo,
    cancelled: p.booking.status === "CANCELLED",
    branch: p.booking.branch.name,
    customer: p.booking.customer.name,
    mobile: p.booking.customer.mobile,
  }));

  const byMethod = new Map<PaymentMethodName, number>();
  const byBranch = new Map<string, number>();
  for (const r of rows) {
    byMethod.set(r.method, (byMethod.get(r.method) ?? 0) + r.amount);
    byBranch.set(r.branch, (byBranch.get(r.branch) ?? 0) + r.amount);
  }
  return {
    rows,
    total: rows.reduce((s, r) => s + r.amount, 0),
    byMethod: PAYMENT_METHODS.filter((k) => byMethod.has(k)).map((k) => ({ method: k, amount: byMethod.get(k)! })),
    byBranch: [...byBranch.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
  };
}

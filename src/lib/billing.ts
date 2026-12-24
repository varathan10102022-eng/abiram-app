import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";

export const BILLING_TABS = ["QUOTES", "INVOICES", "DUE", "ALL"] as const;
export type BillingTab = (typeof BILLING_TABS)[number];
export const parseBillingTab = (v: unknown): BillingTab => (BILLING_TABS.includes(v as BillingTab) ? (v as BillingTab) : "QUOTES");

export type BillingRow = {
  kind: "QUOTATION" | "INVOICE";
  id: string;
  no: string;
  customer: string;
  mobile: string;
  branch: string;
  total: number;
  paid: number;
  balance: number;
  status: string;
  createdAt: string;
};

/**
 * Billing in one list: quotations not yet paid, and invoices (quotations that received payment).
 * branchId = one showroom; null = all.
 */
export async function listBilling(branchId: string | null, tab: BillingTab) {
  const scope = branchId ? { branchId } : {};
  const openQuotes: Prisma.QuotationWhereInput = { ...scope, booking: null, status: { not: "CANCELLED" } };
  const due: Prisma.BookingWhereInput = { ...scope, status: { not: "CANCELLED" }, balanceDue: { gt: 0 } };

  const wantQuotes = tab === "QUOTES" || tab === "ALL";
  const wantInvoices = tab !== "QUOTES";
  const [quotes, invoices, counts, dueSum] = await Promise.all([
    wantQuotes
      ? db.quotation.findMany({
          where: tab === "ALL" ? { ...scope, booking: null } : openQuotes,
          include: { customer: { select: { name: true, mobile: true } }, branch: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 200,
        })
      : Promise.resolve([]),
    wantInvoices
      ? db.booking.findMany({
          where: tab === "DUE" ? due : scope,
          include: { customer: { select: { name: true, mobile: true } }, branch: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 200,
        })
      : Promise.resolve([]),
    Promise.all([
      db.quotation.count({ where: openQuotes }),
      db.booking.count({ where: scope }),
      db.booking.count({ where: due }),
      db.quotation.count({ where: { ...scope, booking: null } }),
    ]),
    db.booking.aggregate({ where: due, _sum: { balanceDue: true } }),
  ]);

  const now = new Date();
  const rows: BillingRow[] = [
    ...quotes.map((q) => ({
      kind: "QUOTATION" as const,
      id: q.id,
      no: q.serialNo,
      customer: q.customerName ?? q.customer.name,
      mobile: q.customerMobile ?? q.customer.mobile,
      branch: q.branch.name,
      total: toNumber(q.totalAmount),
      paid: 0,
      balance: 0,
      status: q.status === "SENT" && q.validUntil < now ? "EXPIRED" : q.status,
      createdAt: q.createdAt.toISOString(),
    })),
    ...invoices.map((b) => ({
      kind: "INVOICE" as const,
      id: b.id,
      no: b.invoiceNo ?? b.bookingNo,
      customer: b.customer.name,
      mobile: b.customer.mobile,
      branch: b.branch.name,
      total: toNumber(b.agreedAmount),
      paid: toNumber(b.advancePaid),
      balance: toNumber(b.balanceDue),
      status: b.status,
      createdAt: b.createdAt.toISOString(),
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const [quotesCount, invoicesCount, dueCount, allQuotes] = counts;
  return {
    rows,
    counts: { QUOTES: quotesCount, INVOICES: invoicesCount, DUE: dueCount, ALL: allQuotes + invoicesCount } as Record<BillingTab, number>,
    dueTotal: toNumber(dueSum._sum.balanceDue),
  };
}

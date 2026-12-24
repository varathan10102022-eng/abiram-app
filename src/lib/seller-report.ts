import "server-only";
import { db } from "./db";
import { toNumber } from "./format";

export type ReportPeriod = "day" | "month";

/** Start of today / this month, in Indian time. */
function periodStart(period: ReportPeriod, now = new Date()) {
  const ymd = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // 2026-12-07
  return new Date(`${period === "day" ? ymd : `${ymd.slice(0, 7)}-01`}T00:00:00+05:30`);
}

/**
 * A showroom's report for the seller to send the manager: customer visits (every visit gets a
 * quotation), orders received, cash collected and orders in hand — for today or this month so far.
 */
export async function getSellerReport(branchId: string, period: ReportPeriod) {
  const from = periodStart(period);
  const inPeriod = { gte: from };
  const open = ["CONFIRMED", "IN_PRODUCTION", "READY_FOR_DELIVERY"] as const;

  const [branch, quotations, orders, webOrders, payments, inHand] = await Promise.all([
    db.branch.findUnique({ where: { id: branchId }, select: { name: true } }),
    db.quotation.aggregate({
      where: { branchId, createdAt: inPeriod, status: { not: "CANCELLED" } },
      _count: true,
      _sum: { totalAmount: true },
    }),
    db.booking.aggregate({
      where: { branchId, createdAt: inPeriod, status: { not: "CANCELLED" } },
      _count: true,
      _sum: { agreedAmount: true },
    }),
    db.webOrder.aggregate({
      where: { branchId, createdAt: inPeriod, status: { not: "CANCELLED" } },
      _count: true,
      _sum: { totalAmount: true },
    }),
    db.payment.groupBy({
      by: ["method"],
      where: { receivedAt: inPeriod, booking: { branchId } },
      _sum: { amount: true },
    }),
    db.booking.aggregate({
      where: { branchId, status: { in: [...open] } },
      _count: true,
      _sum: { agreedAmount: true, balanceDue: true },
    }),
  ]);

  const byMethod = payments
    .map((p) => ({ method: p.method, amount: toNumber(p._sum.amount) }))
    .filter((p) => p.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    branchName: branch?.name ?? "Showroom",
    from: from.toISOString(),
    visits: { count: quotations._count, value: toNumber(quotations._sum.totalAmount) },
    orders: { count: orders._count, value: toNumber(orders._sum.agreedAmount) },
    webOrders: { count: webOrders._count, value: toNumber(webOrders._sum.totalAmount) },
    cash: { total: byMethod.reduce((n, p) => n + p.amount, 0), byMethod },
    inHand: { count: inHand._count, value: toNumber(inHand._sum.agreedAmount), balance: toNumber(inHand._sum.balanceDue) },
  };
}
export type SellerReport = Awaited<ReturnType<typeof getSellerReport>>;

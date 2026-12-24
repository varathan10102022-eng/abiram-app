import "server-only";
import { db } from "./db";
import { toNumber } from "./format";

/**
 * Everything still open, in one place: website orders, proforma invoices, production orders
 * and branch transfers on the road. branchId = one showroom; null = all (master admin).
 */
export async function getOngoing(branchId: string | null) {
  const now = new Date();
  const branch = branchId ? { branchId } : {};
  const [webOrders, proformas, production, transfers, invoices] = await Promise.all([
    db.webOrder.findMany({
      where: { ...branch, status: { in: ["NEW", "CONFIRMED"] } },
      include: { branch: { select: { name: true } }, _count: { select: { items: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.quotation.findMany({
      // Quotations still waiting for payment (paid ones show as invoices).
      where: { ...branch, booking: null, OR: [{ status: "ACCEPTED" }, { status: "SENT", validUntil: { gte: now } }] },
      include: { branch: { select: { name: true } }, customer: { select: { name: true } }, _count: { select: { productionOrders: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.productionOrder.findMany({
      where: {
        status: { not: "COMPLETED" },
        ...(branchId ? { OR: [{ quotation: { branchId } }, { booking: { branchId } }] } : {}),
      },
      include: {
        product: { select: { name: true } },
        quotation: { select: { serialNo: true, branch: { select: { name: true } } } },
        booking: { select: { branch: { select: { name: true } } } },
      },
      orderBy: { targetDate: "asc" },
    }),
    db.deliveryChallan.findMany({
      where: { status: "IN_TRANSIT", ...(branchId ? { OR: [{ fromBranchId: branchId }, { toBranchId: branchId }] } : {}) },
      include: { fromBranch: { select: { name: true } }, toBranch: { select: { name: true } }, _count: { select: { items: true } } },
      orderBy: { createdAt: "asc" },
    }),
    // Invoices still open: goods not handed over yet, or money still due.
    db.booking.findMany({
      where: {
        ...branch,
        status: { not: "CANCELLED" },
        OR: [{ status: { in: ["CONFIRMED", "IN_PRODUCTION", "READY_FOR_DELIVERY"] } }, { balanceDue: { gt: 0 } }],
      },
      include: { branch: { select: { name: true } }, customer: { select: { name: true } } },
      orderBy: { deliveryDate: "asc" },
    }),
  ]);

  return {
    webOrders: webOrders.map((o) => ({
      id: o.id, no: o.orderNo, who: o.name, mobile: o.mobile, branch: o.branch.name, status: o.status,
      total: toNumber(o.totalAmount), items: o._count.items, since: o.createdAt,
    })),
    proformas: proformas.map((q) => ({
      id: q.id, no: q.serialNo, who: q.customerName ?? q.customer.name, branch: q.branch.name, status: q.status,
      total: toNumber(q.totalAmount), production: q._count.productionOrders, since: q.createdAt, validUntil: q.validUntil,
    })),
    production: production.map((p) => ({
      id: p.id, no: p.orderNo, what: `${p.product.name} × ${p.quantity}`, branch: p.quotation?.branch.name ?? p.booking?.branch.name ?? "—",
      ref: p.quotation?.serialNo ?? null, status: p.status, progress: p.progress, target: p.targetDate, overdue: p.targetDate < now,
    })),
    invoices: invoices.map((b) => ({
      id: b.id, no: b.invoiceNo ?? b.bookingNo, who: b.customer.name, branch: b.branch.name, status: b.status,
      total: toNumber(b.agreedAmount), balance: toNumber(b.balanceDue), delivery: b.deliveryDate,
      late: b.status !== "DELIVERED" && b.deliveryDate < now,
    })),
    transfers: transfers.map((t) => ({
      id: t.id, no: t.challanNo, from: t.fromBranch.name, to: t.toBranch.name, items: t._count.items, since: t.createdAt,
      incoming: branchId ? t.toBranchId === branchId : false,
    })),
  };
}
export type Ongoing = Awaited<ReturnType<typeof getOngoing>>;

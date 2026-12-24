import "server-only";
import type { BookingStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";

export const SALE_TABS = ["OPEN", "DUE", "DONE", "ALL"] as const;
export type SaleTab = (typeof SALE_TABS)[number];
export const parseSaleTab = (v: unknown): SaleTab => (SALE_TABS.includes(v as SaleTab) ? (v as SaleTab) : "OPEN");

/** Sales whose goods haven't been handed over yet. */
const OPEN_STATUS: BookingStatus[] = ["CONFIRMED", "IN_PRODUCTION", "READY_FOR_DELIVERY"];

function whereFor(tab: SaleTab): Prisma.BookingWhereInput {
  switch (tab) {
    case "OPEN":
      return { status: { in: OPEN_STATUS } };
    case "DUE":
      return { status: { not: "CANCELLED" }, balanceDue: { gt: 0 } };
    case "DONE":
      return { status: "DELIVERED", balanceDue: { lte: 0 } };
    default:
      return {};
  }
}

/** Sales for one branch (null = all branches), with tab counts and the total still owed. */
export async function listSales(branchId: string | null, tab: SaleTab) {
  const scope: Prisma.BookingWhereInput = branchId ? { branchId } : {};
  const [rows, counts, due] = await Promise.all([
    db.booking.findMany({
      where: { ...scope, ...whereFor(tab) },
      include: {
        customer: { select: { name: true, mobile: true } },
        branch: { select: { name: true } },
        seller: { select: { name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    Promise.all(SALE_TABS.map(async (t) => [t, await db.booking.count({ where: { ...scope, ...whereFor(t) } })] as const)),
    db.booking.aggregate({ where: { ...scope, ...whereFor("DUE") }, _sum: { balanceDue: true } }),
  ]);
  return {
    rows: rows.map((b) => ({
      id: b.id,
      bookingNo: b.bookingNo,
      customer: b.customer.name,
      mobile: b.customer.mobile,
      branch: b.branch.name,
      seller: b.seller.name,
      total: toNumber(b.agreedAmount),
      paid: toNumber(b.advancePaid),
      balance: toNumber(b.balanceDue),
      status: b.status,
      walkIn: b.source === "WALK_IN",
      items: b._count.items,
      deliveryDate: b.deliveryDate.toISOString(),
      createdAt: b.createdAt.toISOString(),
    })),
    counts: Object.fromEntries(counts) as Record<SaleTab, number>,
    dueTotal: toNumber(due._sum.balanceDue),
  };
}
export type SaleRow = Awaited<ReturnType<typeof listSales>>["rows"][number];

export async function getSale(id: string) {
  const b = await db.booking.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, name: true, address: true, phone: true } },
      seller: { select: { name: true } },
      customer: { select: { name: true, mobile: true, address: true, city: true } },
      quotation: { select: { id: true, serialNo: true } },
      items: { orderBy: { sortOrder: "asc" }, include: { product: { select: { name: true } }, variant: { select: { sku: true } } } },
      payments: { orderBy: { receivedAt: "asc" }, include: { receivedBy: { select: { name: true } } } },
      productionOrders: {
        orderBy: { orderNo: "asc" },
        select: { id: true, orderNo: true, status: true, quantity: true, progress: true, targetDate: true, product: { select: { name: true } } },
      },
    },
  });
  if (!b) return null;
  return {
    id: b.id,
    bookingNo: b.bookingNo,
    invoiceNo: b.invoiceNo,
    quotation: b.quotation ? { id: b.quotation.id, serialNo: b.quotation.serialNo } : null,
    pricesEditedAt: b.pricesEditedAt?.toISOString() ?? null,
    status: b.status,
    walkIn: b.source === "WALK_IN",
    notes: b.notes,
    createdAt: b.createdAt.toISOString(),
    deliveryDate: b.deliveryDate.toISOString(),
    handedOverAt: b.handedOverAt?.toISOString() ?? null,
    branch: b.branch,
    seller: b.seller.name,
    customer: {
      name: b.customer.name,
      mobile: b.customer.mobile,
      address: [b.customer.address, b.customer.city].filter(Boolean).join(", "),
    },
    items: b.items.map((i) => ({
      id: i.id,
      name: i.productName ?? i.product.name,
      label: i.variantLabel ?? "",
      sku: i.sku ?? i.variant?.sku ?? "",
      qty: i.quantity,
      mrp: i.mrp === null ? toNumber(i.unitPrice) : toNumber(i.mrp),
      price: toNumber(i.unitPrice),
      originalPrice: i.originalPrice === null ? toNumber(i.unitPrice) : toNumber(i.originalPrice),
      fromStock: i.fromStock,
      toProduction: i.toProduction,
    })),
    total: toNumber(b.agreedAmount),
    gstPercent: b.gstPercent,
    paid: toNumber(b.advancePaid),
    balance: toNumber(b.balanceDue),
    payments: b.payments.map((p) => ({
      id: p.id,
      receiptNo: p.receiptNo,
      amount: toNumber(p.amount),
      method: p.method,
      reference: p.reference,
      note: p.note,
      by: p.receivedBy.name,
      at: p.receivedAt.toISOString(),
    })),
    production: b.productionOrders.map((p) => ({
      id: p.id, orderNo: p.orderNo, status: p.status, qty: p.quantity, progress: p.progress, name: p.product.name,
      target: p.targetDate.toISOString(),
    })),
  };
}
export type SaleView = NonNullable<Awaited<ReturnType<typeof getSale>>>;

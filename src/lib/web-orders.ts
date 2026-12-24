import "server-only";
import type { WebOrderStatus } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";

export const WEB_ORDER_TABS = ["NEW", "CONFIRMED", "COMPLETED", "CANCELLED", "ALL"] as const;
export type WebOrderTab = (typeof WEB_ORDER_TABS)[number];

export function parseTab(v: unknown): WebOrderTab {
  return WEB_ORDER_TABS.includes(v as WebOrderTab) ? (v as WebOrderTab) : "NEW";
}

/** Orders for one branch (null = all branches). */
export async function listWebOrders(branchId: string | null, tab: WebOrderTab) {
  const where = { ...(branchId ? { branchId } : {}), ...(tab === "ALL" ? {} : { status: tab as WebOrderStatus }) };
  const [orders, counts] = await Promise.all([
    db.webOrder.findMany({
      where,
      include: { branch: { select: { name: true } }, _count: { select: { items: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.webOrder.groupBy({ by: ["status"], where: branchId ? { branchId } : {}, _count: true }),
  ]);
  return {
    orders: orders.map((o) => ({
      id: o.id, orderNo: o.orderNo, name: o.name, mobile: o.mobile, city: o.city, branch: o.branch.name,
      total: toNumber(o.totalAmount), items: o._count.items, status: o.status, createdAt: o.createdAt,
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) as Partial<Record<WebOrderStatus, number>>,
  };
}

export async function getWebOrder(id: string) {
  const o = await db.webOrder.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, name: true } },
      handledBy: { select: { name: true } },
      customer: { select: { id: true, _count: { select: { webOrders: true } } } },
      items: { include: { product: { select: { id: true, images: { where: { isPrimary: true }, take: 1, select: { url: true } } } } } },
    },
  });
  if (!o) return null;
  return {
    id: o.id, orderNo: o.orderNo, status: o.status, createdAt: o.createdAt,
    name: o.name, mobile: o.mobile, address: o.address, city: o.city, pincode: o.pincode, notes: o.notes,
    branchId: o.branch.id, branchName: o.branch.name,
    total: toNumber(o.totalAmount), staffNote: o.staffNote, handledBy: o.handledBy?.name ?? null, handledAt: o.handledAt,
    previousOrders: o.customer._count.webOrders - 1,
    items: o.items.map((i) => ({
      id: i.id, productId: i.productId, name: i.productName, label: i.variantLabel, sku: i.sku,
      qty: i.quantity, price: toNumber(i.unitPrice), imageUrl: i.product.images[0]?.url ?? null, fromStock: i.fromStock,
    })),
  };
}
export type WebOrderView = NonNullable<Awaited<ReturnType<typeof getWebOrder>>>;

export async function countNewWebOrders(branchId: string | null) {
  return db.webOrder.count({ where: { status: "NEW", ...(branchId ? { branchId } : {}) } });
}

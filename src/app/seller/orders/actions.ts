"use server";

import { refresh } from "next/cache";
import type { WebOrderStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Result = { ok: true } | { ok: false; error: string };

// Allowed next steps for each status.
const NEXT: Record<WebOrderStatus, WebOrderStatus[]> = {
  NEW: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

/** Seller (own branch) or master admin moves a website order along. */
export async function updateWebOrder(orderId: string, status: WebOrderStatus, note: string): Promise<Result> {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const text = String(note ?? "").trim().slice(0, 500);
  const order = await db.webOrder.findUnique({
    where: { id: String(orderId) },
    select: { id: true, orderNo: true, status: true, branchId: true, items: { select: { productId: true, variantId: true, fromStock: true } } },
  });
  if (!order) return { ok: false, error: "Order not found." };
  if (user.role === "SELLER" && order.branchId !== user.branchId) return { ok: false, error: "This order belongs to another branch." };
  if (!NEXT[order.status]?.includes(status)) return { ok: false, error: `A ${order.status.toLowerCase()} order can't be marked ${status.toLowerCase()}.` };
  if (status === "CANCELLED" && text.length < 3) return { ok: false, error: "Write why the order is cancelled." };

  const moved = await db.$transaction(async (tx) => {
    // Only move it if nobody else changed it in the meantime.
    const res = await tx.webOrder.updateMany({
      where: { id: order.id, status: order.status },
      data: { status, staffNote: text || undefined, handledById: user.id, handledAt: new Date() },
    });
    if (res.count === 0) return false;

    // Cancelled: the pieces taken from stock when the customer ordered go back on the shelf.
    if (status === "CANCELLED") {
      for (const item of order.items) {
        if (item.fromStock <= 0 || !item.variantId) continue;
        const stock = await tx.stock.upsert({
          where: { variantId_branchId: { variantId: item.variantId, branchId: order.branchId } },
          update: { quantity: { increment: item.fromStock } },
          create: { productId: item.productId, variantId: item.variantId, branchId: order.branchId, quantity: item.fromStock },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            variantId: item.variantId,
            branchId: order.branchId,
            userId: user.id,
            quantityBefore: stock.quantity - item.fromStock,
            quantityAfter: stock.quantity,
            change: item.fromStock,
            reason: "OTHER",
            note: `Back in stock: website order ${order.orderNo} cancelled`,
          },
        });
      }
    }
    return true;
  });
  if (!moved) return { ok: false, error: "Someone else just updated this order. Reload the page." };
  refresh();
  return { ok: true };
}

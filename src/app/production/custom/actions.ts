"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_CUSTOM_DAYS } from "@/lib/custom-order-input";
import { notifyRoles } from "@/lib/custom-orders";

type Result = { ok: true } | { ok: false; error: string };

/** Production in-charge: Yes with the days needed (it goes to the catalog admin), or back to the seller with the reason. */
export async function answerCustomOrder(orderId: string, answer: { yes: boolean; days?: number; note?: string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const note = String(answer.note ?? "").trim().slice(0, 300);
  const days = Math.round(Number(answer.days));
  const yes = answer.yes === true;
  if (yes && !(days >= 1 && days <= MAX_CUSTOM_DAYS)) return { ok: false, error: `Enter the days needed (1–${MAX_CUSTOM_DAYS}).` };
  if (!yes && note.length < 3) return { ok: false, error: "Write what the seller should correct, or why it can't be made." };

  const done = await db.$transaction(async (tx) => {
    const moved = await tx.customOrder.updateMany({
      where: { id: String(orderId), status: "PRODUCTION_REVIEW" },
      data: yes
        ? { status: "CATALOG_REVIEW", productionBy: user.name, productionById: user.id, productionAt: new Date(), productionDays: days, productionNote: note || null }
        : { status: "RETURNED", returnedBy: user.name, returnReason: note },
    });
    if (moved.count === 0) return false;
    const o = await tx.customOrder.findUniqueOrThrow({ where: { id: String(orderId) } });
    const what = `${o.name} × ${o.quantity}`;
    await tx.notification.create({
      data: {
        userId: o.sellerId,
        title: yes ? `✓ Production can make ${o.orderNo}` : `${o.orderNo} was sent back by production`,
        body: yes ? `${what} · about ${days} days · now with the catalog admin` : `${what} · ${note}`,
        link: `/seller/custom-orders/${o.id}`,
      },
    });
    if (yes) {
      await notifyRoles(tx, ["CATALOG_ADMIN", "MASTER_ADMIN"], user.id, {
        title: `Custom order ${o.orderNo} needs your approval`,
        body: `${what} · production needs ${days} days`,
        link: `/catalog/custom/${o.id}`,
      });
    }
    return true;
  });
  if (!done) return { ok: false, error: "This order was already answered or changed. Reload the page." };
  refresh();
  return { ok: true };
}

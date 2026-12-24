"use server";

import { refresh } from "next/cache";
import type { ProductionStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Result = { ok: true } | { ok: false; error: string };
export type ProductionStep = "accept" | "flag" | "start" | "progress" | "complete";

// Which steps are allowed from each status.
const ALLOWED: Record<ProductionStatus, ProductionStep[]> = {
  PENDING_ACCEPTANCE: ["accept", "flag"],
  FLAGGED: ["accept"],
  ACCEPTED: ["start", "flag"],
  IN_PROGRESS: ["progress", "complete", "flag"],
  COMPLETED: [],
};

/** Production staff (or master admin) move a production order through the factory. */
export async function updateProductionOrder(id: string, step: ProductionStep, opts: { progress?: number; reason?: string } = {}): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const order = await db.productionOrder.findUnique({
    where: { id: String(id) },
    include: {
      product: { select: { name: true } },
      quotation: { select: { id: true, serialNo: true, branchId: true } },
      booking: { select: { id: true, bookingNo: true, branchId: true, status: true } },
    },
  });
  if (!order) return { ok: false, error: "Production order not found." };
  if (!ALLOWED[order.status].includes(step)) return { ok: false, error: "That step isn't possible any more. Reload the page." };

  const reason = String(opts.reason ?? "").trim().slice(0, 300);
  if (step === "flag" && reason.length < 3) return { ok: false, error: "Write what the problem is." };
  const progress = Math.round(Math.min(99, Math.max(1, Number(opts.progress ?? 0))));
  if (step === "progress" && !Number.isFinite(progress)) return { ok: false, error: "Choose the progress." };

  const now = new Date();
  const data =
    step === "accept"
      ? { status: "ACCEPTED" as const, flagReason: null, assignedToId: order.assignedToId ?? user.id }
      : step === "flag"
        ? { status: "FLAGGED" as const, flagReason: reason }
        : step === "start"
          ? { status: "IN_PROGRESS" as const, startedAt: now, progress: Math.max(order.progress, 5) }
          : step === "progress"
            ? { progress }
            : { status: "COMPLETED" as const, progress: 100, completedAt: now };

  const moved = await db.productionOrder.updateMany({ where: { id: order.id, status: order.status }, data });
  if (moved.count === 0) return { ok: false, error: "Someone else just updated this order. Reload the page." };

  // A counter sale waiting on the factory becomes "ready for delivery" once its last piece is made.
  let saleReady = false;
  // Read again: a custom order's invoice may have been made since this page was opened.
  const booking = step === "complete" ? (await db.productionOrder.findUnique({ where: { id: order.id }, select: { booking: { select: { id: true, status: true } } } }))?.booking : null;
  if (booking && booking.status === "IN_PRODUCTION") {
    const stillOpen = await db.productionOrder.count({ where: { bookingId: booking.id, status: { not: "COMPLETED" } } });
    if (stillOpen === 0) {
      const res = await db.booking.updateMany({ where: { id: booking.id, status: "IN_PRODUCTION" }, data: { status: "READY_FOR_DELIVERY" } });
      saleReady = res.count > 0;
    }
  }

  // Tell the showroom that asked for it when it's accepted, has a problem, or is ready.
  if (step === "accept" || step === "flag" || step === "complete") {
    const branchId = order.quotation?.branchId ?? order.booking?.branchId ?? null;
    const staff = await db.user.findMany({
      where: { status: "ACTIVE", OR: [{ role: "MASTER_ADMIN" }, ...(branchId ? [{ role: "SELLER" as const, branchId }] : [])] },
      select: { id: true, role: true },
    });
    const title =
      step === "accept"
        ? `Production accepted ${order.orderNo}`
        : step === "flag"
          ? `Production problem on ${order.orderNo}`
          : `Ready: ${order.orderNo} is made`;
    const forWhat = order.quotation ? ` · for ${order.quotation.serialNo}` : order.booking ? ` · for ${order.booking.bookingNo}` : "";
    const body = `${order.product.name} × ${order.quantity}${forWhat}${step === "flag" ? ` · ${reason}` : ""}${saleReady ? " · sale is ready for delivery" : ""}`;
    const others = staff.filter((u) => u.id !== user.id);
    if (others.length) {
      await db.notification.createMany({
        data: others.map((u) => ({
          userId: u.id,
          title,
          body,
          link: order.quotation
            ? u.role === "MASTER_ADMIN"
              ? `/admin/quotations/${order.quotation.id}`
              : `/seller/quotations/${order.quotation.id}`
            : order.booking
              ? u.role === "MASTER_ADMIN"
                ? `/admin/sales/${order.booking.id}`
                : `/seller/sales/${order.booking.id}`
              : u.role === "MASTER_ADMIN"
                ? `/production/${order.id}`
                : null,
        })),
      });
    }
  }

  refresh();
  return { ok: true };
}

const MAX_MAKE_DAYS = 180;

/**
 * Production answers a seller's "can you make it?": Yes with the days needed, or No with the reason.
 * The seller can only make the invoice after a Yes.
 */
export async function answerMakeCheck(itemId: string, answer: { yes: boolean; days?: number; note?: string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const item = await db.quotationItem.findUnique({
    where: { id: String(itemId) },
    include: { quotation: { select: { id: true, serialNo: true, sellerId: true, status: true, booking: { select: { id: true } } } }, product: { select: { name: true } } },
  });
  if (!item || !item.makeCheck) return { ok: false, error: "Request not found." };
  if (item.quotation.booking || item.quotation.status === "CANCELLED") return { ok: false, error: "This quotation is already closed. Reload the page." };

  const note = String(answer.note ?? "").trim().slice(0, 300);
  const days = Math.round(Number(answer.days));
  if (answer.yes && !(days >= 1 && days <= MAX_MAKE_DAYS)) return { ok: false, error: `Enter the days needed (1–${MAX_MAKE_DAYS}).` };
  if (!answer.yes && note.length < 3) return { ok: false, error: "Write why it can't be made (e.g. no machine for this design)." };

  const name = item.productName ?? item.product.name;
  await db.$transaction([
    db.quotationItem.update({
      where: { id: item.id },
      data: {
        makeCheck: answer.yes ? "YES" : "NO",
        makeAnsweredAt: new Date(),
        makeAnsweredBy: user.name,
        makeDays: answer.yes ? days : null,
        makeNote: note || null,
      },
    }),
    db.notification.create({
      data: {
        userId: item.quotation.sellerId,
        title: answer.yes ? `✓ Production can make ${name}` : `✗ Production can't make ${name}`,
        body: answer.yes ? `${item.quotation.serialNo} · about ${days} days${note ? ` · ${note}` : ""}` : `${item.quotation.serialNo} · ${note}`,
        link: `/seller/quotations/${item.quotation.id}`,
      },
    }),
  ]);
  refresh();
  return { ok: true };
}

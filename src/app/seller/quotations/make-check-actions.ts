"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { canBeMade, needsAsking } from "@/lib/make-check";

type Result = { ok: true; asked: number } | { ok: false; error: string };

/**
 * The seller asks production "can you make it?" for every made-to-order line this showroom is short
 * of (not yet asked, or asked again after a No). Production answers on their page.
 */
export async function askProduction(quotationId: string): Promise<Result> {
  const user = await requireRole("SELLER");
  const q = await db.quotation.findUnique({
    where: { id: String(quotationId) },
    include: {
      booking: { select: { id: true } },
      items: {
        include: {
          product: { select: { name: true, madeByUs: true } },
          variant: { select: { stock: { select: { branchId: true, quantity: true } } } },
        },
      },
    },
  });
  if (!q || q.branchId !== user.branchId) return { ok: false, error: "Quotation not found." };
  if (q.status === "CANCELLED") return { ok: false, error: "This quotation is cancelled." };
  if (q.booking) return { ok: false, error: "This quotation already has an invoice." };

  const lines = q.items.filter((i) =>
    needsAsking({
      name: i.productName ?? i.product.name,
      qty: i.quantity,
      stockHere: i.variant?.stock.find((s) => s.branchId === q.branchId)?.quantity ?? 0,
      makeable: canBeMade(i.product.madeByUs, i.variant?.stock ?? [], i.makeCheck),
      makeCheck: i.makeCheck,
    }),
  );
  if (lines.length === 0) return { ok: false, error: "Nothing to ask — every piece is in stock or already asked." };

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.quotationItem.updateMany({
      where: { id: { in: lines.map((l) => l.id) } },
      data: { makeCheck: "ASKED", makeAskedAt: now, makeAnsweredAt: null, makeAnsweredBy: null, makeDays: null, makeNote: null },
    });
    const staff = await tx.user.findMany({ where: { status: "ACTIVE", role: "PRODUCTION" }, select: { id: true } });
    const names = lines.map((l) => `${l.productName ?? l.product.name} × ${l.quantity}`).join(", ");
    await tx.notification.createMany({
      data: staff.map((u) => ({
        userId: u.id,
        title: `Can we make it? ${q.serialNo}`,
        body: `${names} · ${user.branchName ?? ""} · asked by ${user.name}`,
        link: "/production#can-we-make-it",
      })),
    });
  });
  refresh();
  return { ok: true, asked: lines.length };
}

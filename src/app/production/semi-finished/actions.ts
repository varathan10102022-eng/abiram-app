"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { variantLabel } from "@/lib/variants";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const MAX_PIECES = 100_000;
const asInt = (v: unknown) => Math.round(Number(v));

const itemInput = z.object({
  name: z.string().trim().min(2, { error: "Enter a name." }).max(100),
  note: z.string().trim().max(300),
  imageUrl: z.string().trim().max(500).refine((s) => s === "" || s.startsWith("/media/") || s.startsWith("https://"), { error: "That photo isn't valid." }),
});

/** Production adds a semi-finished item: its own name, photo and the pieces in hand. */
export async function addSemiItem(raw: { name: string; note: string; imageUrl: string; quantity: number | string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const quantity = asInt(raw.quantity || 0);
  if (!(quantity >= 0 && quantity <= MAX_PIECES)) return { ok: false, error: "Enter how many pieces are made so far." };
  const d = parsed.data;
  await db.$transaction(async (tx) => {
    const item = await tx.semiFinishedItem.create({ data: { name: d.name, note: d.note || null, imageUrl: d.imageUrl || null, quantity, createdById: user.id } });
    if (quantity > 0) await tx.semiFinishedMove.create({ data: { itemId: item.id, kind: "ADDED", change: quantity, quantityAfter: quantity, note: "First count", userId: user.id } });
  });
  refresh();
  return { ok: true, message: `Added ${d.name}.` };
}

/** Rename, change the note or the photo. */
export async function updateSemiItem(id: string, raw: { name: string; note: string; imageUrl: string }): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const d = parsed.data;
  const res = await db.semiFinishedItem.updateMany({ where: { id }, data: { name: d.name, note: d.note || null, imageUrl: d.imageUrl || null } });
  if (res.count === 0) return { ok: false, error: "This item no longer exists." };
  refresh();
  return { ok: true, message: "Saved." };
}

/** More pieces made (+) or some used up / written off (−). */
export async function adjustSemi(id: string, delta: number, note: string): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const change = asInt(delta);
  if (!change || Math.abs(change) > MAX_PIECES) return { ok: false, error: "Enter how many pieces." };
  const text = String(note ?? "").trim().slice(0, 200);
  const done = await db.$transaction(async (tx) => {
    const item = await tx.semiFinishedItem.findUnique({ where: { id } });
    if (!item) return "This item no longer exists.";
    if (item.quantity + change < 0) return `Only ${item.quantity} piece${item.quantity === 1 ? "" : "s"} in hand.`;
    const upd = await tx.semiFinishedItem.updateMany({ where: { id, quantity: item.quantity }, data: { quantity: item.quantity + change } });
    if (upd.count === 0) return "Someone else just changed this. Try again.";
    await tx.semiFinishedMove.create({
      data: { itemId: id, kind: change > 0 ? "ADDED" : "ADJUSTED", change, quantityAfter: item.quantity + change, note: text || null, userId: user.id },
    });
    return null;
  });
  if (done) return { ok: false, error: done };
  refresh();
  return { ok: true };
}

/** Takes an item off the list (or puts it back). Its history is kept. */
export async function setSemiActive(id: string, active: boolean): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.semiFinishedItem.updateMany({ where: { id }, data: { active } });
  refresh();
  return { ok: true };
}

export type VariantHit = { variantId: string; label: string; sku: string };

/** Finds a published product's colour by name or SKU, for converting semi-finished pieces into it. */
export async function searchVariants(query: string): Promise<VariantHit[]> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const q = String(query ?? "").trim();
  if (q.length < 2) return [];
  const rows = await db.productVariant.findMany({
    where: { product: { status: "PUBLISHED" }, OR: [{ sku: { contains: q, mode: "insensitive" } }, { product: { name: { contains: q, mode: "insensitive" } } }] },
    select: { id: true, sku: true, colorName: true, sizeLabel: true, product: { select: { name: true } } },
    orderBy: { sku: "asc" },
    take: 10,
  });
  return rows.map((v) => ({ variantId: v.id, sku: v.sku, label: `${v.product.name} – ${variantLabel(v)}` }));
}

/**
 * The pieces are finished: take them off the semi-finished count and add them to a published product's
 * stock at a showroom (so they show in the stock list and the online store).
 */
export async function convertSemi(raw: { id: string; variantId: string; branchId: string; quantity: number | string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const qty = asInt(raw.quantity);
  if (!(qty >= 1 && qty <= MAX_PIECES)) return { ok: false, error: "Enter how many pieces to convert." };

  const [variant, branch] = await Promise.all([
    db.productVariant.findFirst({ where: { id: raw.variantId, product: { status: "PUBLISHED" } }, select: { id: true, productId: true, colorName: true, sizeLabel: true, product: { select: { name: true } } } }),
    db.branch.findFirst({ where: { id: raw.branchId, opened: true }, select: { id: true, name: true } }),
  ]);
  if (!variant) return { ok: false, error: "Choose the product it becomes." };
  if (!branch) return { ok: false, error: "Choose the showroom that receives the pieces." };

  const failure = await db.$transaction(async (tx) => {
    const item = await tx.semiFinishedItem.findUnique({ where: { id: raw.id } });
    if (!item) return "This item no longer exists.";
    if (item.quantity < qty) return `Only ${item.quantity} piece${item.quantity === 1 ? "" : "s"} in hand.`;
    const taken = await tx.semiFinishedItem.updateMany({ where: { id: item.id, quantity: { gte: qty } }, data: { quantity: { decrement: qty } } });
    if (taken.count === 0) return "Someone else just changed this. Try again.";

    const stock = await tx.stock.upsert({
      where: { variantId_branchId: { variantId: variant.id, branchId: branch.id } },
      update: { quantity: { increment: qty } },
      create: { productId: variant.productId, variantId: variant.id, branchId: branch.id, quantity: qty },
    });
    const target = `${variant.product.name} – ${variantLabel(variant)}`;
    await tx.stockMovement.create({
      data: {
        productId: variant.productId, variantId: variant.id, branchId: branch.id, userId: user.id,
        quantityBefore: stock.quantity - qty, quantityAfter: stock.quantity, change: qty, reason: "RECEIVED",
        note: `Finished in the factory (from semi-finished: ${item.name})`,
      },
    });
    await tx.semiFinishedMove.create({
      data: { itemId: item.id, kind: "CONVERTED", change: -qty, quantityAfter: item.quantity - qty, note: `To ${target} · ${branch.name}`, variantId: variant.id, branchId: branch.id, userId: user.id },
    });
    return null;
  });
  if (failure) return { ok: false, error: failure };
  refresh();
  return { ok: true, message: `${qty} piece${qty === 1 ? "" : "s"} added to ${branch.name} stock.` };
}

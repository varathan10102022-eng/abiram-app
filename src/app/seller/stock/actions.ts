"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export type SaveStockResult =
  | { ok: true; saved: number; conflicts: string[] }
  | { ok: false; error: string };

const input = z
  .object({
    changes: z
      .array(
        z.object({
          variantId: z.string().min(1),
          expected: z.number().int().min(0), // quantity the seller saw; guards against overwriting someone else
          quantity: z.number().int().min(0, { error: "Quantity can't be negative." }).max(100_000),
        }),
      )
      .min(1, { error: "No changes to save." })
      .max(500),
    reason: z.enum(["STOCK_COUNT", "RECEIVED", "SOLD", "DAMAGED", "TRANSFER_IN", "TRANSFER_OUT", "OTHER"]),
    note: z.string().trim().max(300).optional(),
    branchId: z.string().optional(), // which branch to edit
  })
  .refine((v) => v.reason !== "OTHER" || (v.note ?? "").length >= 3, {
    error: "Add a short note when the reason is Other.",
    path: ["note"],
  });

/** Sets new quantities for one branch and logs each change. Master admin only — sellers can't edit stock. */
export async function saveStockChanges(raw: unknown): Promise<SaveStockResult> {
  const user = await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid changes." };
  const { changes, reason, note } = parsed.data;

  const branch = parsed.data.branchId ? await db.branch.findUnique({ where: { id: parsed.data.branchId }, select: { id: true } }) : null;
  if (!branch) return { ok: false, error: "Choose a branch to edit." };
  const branchId = branch.id;

  const variants = await db.productVariant.findMany({
    where: { id: { in: changes.map((c) => c.variantId) }, product: { status: "PUBLISHED" } },
    select: { id: true, sku: true, productId: true },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  if (byId.size !== new Set(changes.map((c) => c.variantId)).size) {
    return { ok: false, error: "Some products are no longer in the catalog. Reload the page." };
  }

  const conflicts: string[] = [];
  let saved = 0;
  await db.$transaction(async (tx) => {
    for (const c of changes) {
      const v = byId.get(c.variantId)!;
      const current = await tx.stock.findUnique({ where: { variantId_branchId: { variantId: v.id, branchId } } });
      const before = current?.quantity ?? 0;
      if (before !== c.expected) {
        conflicts.push(v.sku); // changed by someone else since the page loaded
        continue;
      }
      if (before === c.quantity) continue;

      await tx.stock.upsert({
        where: { variantId_branchId: { variantId: v.id, branchId } },
        update: { quantity: c.quantity },
        create: { productId: v.productId, variantId: v.id, branchId, quantity: c.quantity },
      });
      await tx.stockMovement.create({
        data: {
          productId: v.productId,
          variantId: v.id,
          branchId,
          userId: user.id,
          quantityBefore: before,
          quantityAfter: c.quantity,
          change: c.quantity - before,
          reason,
          note: note || null,
        },
      });
      saved++;
    }
  });

  refresh();
  return { ok: true, saved, conflicts };
}

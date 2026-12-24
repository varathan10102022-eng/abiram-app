"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Result = { ok: true } | { ok: false; error: string };

/** "" clears the rate; otherwise whole rupees per piece. */
function parseAmount(raw: unknown): { ok: true; amount: number | null } | { ok: false; error: string } {
  const s = String(raw ?? "").trim();
  if (s === "") return { ok: true, amount: null };
  if (!/^\d{1,6}$/.test(s) || Number(s) < 1) return { ok: false, error: "Enter the rupees per piece, e.g. 150." };
  return { ok: true, amount: Number(s) };
}

/** One amount per piece for a whole category (empty = not set). */
export async function setCategoryRate(categoryId: string, raw: string): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const a = parseAmount(raw);
  if (!a.ok) return a;
  const category = await db.category.findUnique({ where: { id: categoryId }, select: { id: true } });
  if (!category) return { ok: false, error: "This category no longer exists." };
  const existing = await db.pieceRate.findFirst({ where: { categoryId, productId: null }, select: { id: true } });
  if (a.amount === null) {
    if (existing) await db.pieceRate.delete({ where: { id: existing.id } });
  } else if (existing) {
    await db.pieceRate.update({ where: { id: existing.id }, data: { amount: a.amount } });
  } else {
    await db.pieceRate.create({ data: { categoryId, amount: a.amount } });
  }
  refresh();
  return { ok: true };
}

/** A rate for one model (a product); it is used instead of its category's rate. */
export async function setModelRate(productId: string, raw: string): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const a = parseAmount(raw);
  if (!a.ok) return a;
  if (a.amount === null) return { ok: false, error: "Enter the rupees per piece." };
  const product = await db.product.findUnique({ where: { id: productId }, select: { categoryId: true } });
  if (!product) return { ok: false, error: "This model no longer exists." };
  const existing = await db.pieceRate.findFirst({ where: { productId }, select: { id: true } });
  if (existing) await db.pieceRate.update({ where: { id: existing.id }, data: { amount: a.amount } });
  else await db.pieceRate.create({ data: { categoryId: product.categoryId, productId, amount: a.amount } });
  refresh();
  return { ok: true };
}

export async function deleteRate(id: string): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.pieceRate.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

export type ModelHit = { id: string; name: string; sku: string; category: string };

/** Finds a model (product) by name or SKU, to give it its own rate. */
export async function searchModels(query: string): Promise<ModelHit[]> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const q = String(query ?? "").trim();
  if (q.length < 2) return [];
  const rows = await db.product.findMany({
    where: { status: { not: "ARCHIVED" }, OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] },
    select: { id: true, name: true, sku: true, category: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: 10,
  });
  return rows.map((p) => ({ id: p.id, name: p.name, sku: p.sku, category: p.category.name }));
}

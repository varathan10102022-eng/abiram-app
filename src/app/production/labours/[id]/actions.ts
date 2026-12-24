"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { istDate } from "@/lib/attendance";

type Result = { ok: true } | { ok: false; error: string };

/** A real calendar day, not in the future. */
function checkDate(raw: unknown): { ok: true; date: string } | { ok: false; error: string } {
  const s = String(raw ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(`${s}T00:00:00Z`).getTime())) return { ok: false, error: "Pick the date." };
  if (s > istDate()) return { ok: false, error: "The date can't be in the future." };
  return { ok: true, date: s };
}
const whole = (v: unknown, max: number) => {
  const s = String(v ?? "").trim();
  return /^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= max ? Number(s) : null;
};

/** Money given to a labourer ahead of his pay, on a date. */
export async function addAdvance(input: { labourId: string; amount: string; date: string; note: string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const amount = whole(input.amount, 1_000_000);
  if (amount === null) return { ok: false, error: "Enter the advance amount in rupees, e.g. 2000." };
  const d = checkDate(input.date);
  if (!d.ok) return d;
  const labour = await db.labour.findUnique({ where: { id: input.labourId }, select: { id: true } });
  if (!labour) return { ok: false, error: "This labourer no longer exists." };
  await db.labourAdvance.create({ data: { labourId: labour.id, amount, date: d.date, note: String(input.note ?? "").trim().slice(0, 200) || null, createdById: user.id } });
  refresh();
  return { ok: true };
}

export async function deleteAdvance(id: string): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.labourAdvance.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

export type WorkHit = { id: string; name: string; sku: string; category: string; rate: number | null };

/** The piece rate for a model: its own rate, else its category's. */
async function rateOf(productId: string, categoryId: string) {
  const own = await db.pieceRate.findFirst({ where: { productId }, select: { amount: true } });
  if (own) return own.amount;
  const cat = await db.pieceRate.findFirst({ where: { categoryId, productId: null }, select: { amount: true } });
  return cat?.amount ?? null;
}

/** Finds a model by name or SKU, with the piece rate it would be paid at. */
export async function searchWorkModels(query: string): Promise<WorkHit[]> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const q = String(query ?? "").trim();
  if (q.length < 2) return [];
  const rows = await db.product.findMany({
    where: { status: { not: "ARCHIVED" }, OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] },
    select: { id: true, name: true, sku: true, categoryId: true, category: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: 8,
  });
  return Promise.all(rows.map(async (p) => ({ id: p.id, name: p.name, sku: p.sku, category: p.category.name, rate: await rateOf(p.id, p.categoryId) })));
}

/** Pieces a labourer completed on a date, priced at the model's piece rate (copied in now). */
export async function addWork(input: { labourId: string; productId: string; pieces: string; date: string; note: string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const pieces = whole(input.pieces, 100_000);
  if (pieces === null) return { ok: false, error: "Enter how many pieces." };
  const d = checkDate(input.date);
  if (!d.ok) return d;
  const [labour, product] = await Promise.all([
    db.labour.findUnique({ where: { id: input.labourId }, select: { id: true } }),
    db.product.findUnique({ where: { id: input.productId }, select: { id: true, name: true, categoryId: true, category: { select: { name: true } } } }),
  ]);
  if (!labour) return { ok: false, error: "This labourer no longer exists." };
  if (!product) return { ok: false, error: "Choose the model he made." };
  const rate = await rateOf(product.id, product.categoryId);
  if (rate === null) return { ok: false, error: `No piece rate is set for ${product.name} or its category (${product.category.name}). Set it under Piece rates first.` };
  await db.labourWork.create({
    data: { labourId: labour.id, productId: product.id, description: product.name, pieces, rate, amount: pieces * rate, date: d.date, note: String(input.note ?? "").trim().slice(0, 200) || null, createdById: user.id },
  });
  refresh();
  return { ok: true };
}

export async function deleteWork(id: string): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.labourWork.deleteMany({ where: { id } });
  refresh();
  return { ok: true };
}

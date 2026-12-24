"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const MAX = 1_000_000;
/** A quantity with up to 2 decimals (litres, kg…); "" = none. */
const qty = (v: unknown) => Math.round(Number(String(v ?? "").trim() || 0) * 100) / 100;
const toNum = (d: { toString(): string } | null | undefined) => (d ? Number(d.toString()) : 0);

const itemInput = z.object({
  name: z.string().trim().min(2, { error: "Enter the item name." }).max(100),
  unit: z.string().trim().min(1, { error: "Enter the unit (pcs, kg, litre…)." }).max(20),
  note: z.string().trim().max(300),
});

/** A new consumable: screws, fevicol, thinner, paint… with its unit and the count in hand. */
export async function addConsumable(raw: { name: string; unit: string; note: string; quantity: string; reorderLevel: string }): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const quantity = qty(raw.quantity);
  const reorder = String(raw.reorderLevel ?? "").trim() === "" ? null : qty(raw.reorderLevel);
  if (!(quantity >= 0 && quantity <= MAX) || (reorder !== null && !(reorder >= 0 && reorder <= MAX))) return { ok: false, error: "Enter valid quantities." };
  const d = parsed.data;
  const dup = await db.consumableItem.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, active: true }, select: { id: true } });
  if (dup) return { ok: false, error: `${d.name} is already on the list.` };
  await db.$transaction(async (tx) => {
    const item = await tx.consumableItem.create({ data: { name: d.name, unit: d.unit, note: d.note || null, quantity, reorderLevel: reorder, createdById: user.id } });
    if (quantity > 0) await tx.consumableMove.create({ data: { itemId: item.id, kind: "RECEIVED", change: quantity, quantityAfter: quantity, note: "Opening stock", userId: user.id } });
  });
  refresh();
  return { ok: true, message: `Added ${d.name}.` };
}

/** Name, unit, reorder level and note (the count changes only through Received / Used / Set count). */
export async function updateConsumable(id: string, raw: { name: string; unit: string; note: string; reorderLevel: string }): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const reorder = String(raw.reorderLevel ?? "").trim() === "" ? null : qty(raw.reorderLevel);
  if (reorder !== null && !(reorder >= 0 && reorder <= MAX)) return { ok: false, error: "Enter a valid reorder level." };
  const d = parsed.data;
  const res = await db.consumableItem.updateMany({ where: { id }, data: { name: d.name, unit: d.unit, note: d.note || null, reorderLevel: reorder } });
  if (res.count === 0) return { ok: false, error: "This item no longer exists." };
  refresh();
  return { ok: true, message: "Saved." };
}

/** Received (+), Used (−), or Set count (the count after a physical check). */
export async function moveConsumable(id: string, kind: "RECEIVED" | "USED" | "SET", amountRaw: string, note: string): Promise<Result> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const amount = qty(amountRaw);
  if (!(amount >= 0 && amount <= MAX) || (kind !== "SET" && amount === 0)) return { ok: false, error: kind === "SET" ? "Enter the counted quantity." : "Enter how much." };
  const text = String(note ?? "").trim().slice(0, 200);
  const failure = await db.$transaction(async (tx) => {
    const item = await tx.consumableItem.findUnique({ where: { id } });
    if (!item) return "This item no longer exists.";
    const before = toNum(item.quantity);
    const after = kind === "RECEIVED" ? before + amount : kind === "USED" ? before - amount : amount;
    if (after < 0) return `Only ${before} ${item.unit} in hand.`;
    const rounded = Math.round(after * 100) / 100;
    const upd = await tx.consumableItem.updateMany({ where: { id, quantity: item.quantity }, data: { quantity: rounded } });
    if (upd.count === 0) return "Someone else just changed this. Try again.";
    await tx.consumableMove.create({
      data: { itemId: id, kind: kind === "SET" ? "ADJUSTED" : kind, change: Math.round((rounded - before) * 100) / 100, quantityAfter: rounded, note: text || (kind === "SET" ? "Counted again" : null), userId: user.id },
    });
    return null;
  });
  if (failure) return { ok: false, error: failure };
  refresh();
  return { ok: true };
}

/** Takes an item off the list (or puts it back). Its history is kept. */
export async function setConsumableActive(id: string, active: boolean): Promise<Result> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.consumableItem.updateMany({ where: { id }, data: { active } });
  refresh();
  return { ok: true };
}

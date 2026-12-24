import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ConsumableSheet, NewConsumableForm, type ConsumableRow } from "./consumable-list";

export const metadata: Metadata = { title: "Consumables" };

const when = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const num = (d: { toString(): string }) => Number(d.toString());

/** The production store's consumable stock sheet: screws, fevicol, thinner, paints… */
export default async function ConsumablesPage() {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const items = await db.consumableItem.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { moves: { orderBy: { createdAt: "desc" }, take: 5 } },
  });
  const rows: ConsumableRow[] = items.map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    quantity: num(i.quantity),
    reorderLevel: i.reorderLevel === null ? null : num(i.reorderLevel),
    note: i.note ?? "",
    active: i.active,
    history: i.moves.map((m) => {
      const change = num(m.change);
      return { id: m.id, when: when(m.createdAt), text: `${change >= 0 ? "+" : "−"}${Math.abs(change).toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${i.unit}${m.note ? ` · ${m.note}` : ""}` };
    }),
  }));
  // Low items first, then the rest by name.
  const isLow = (r: ConsumableRow) => r.active && r.reorderLevel !== null && r.quantity <= r.reorderLevel;
  rows.sort((a, b) => Number(!a.active) - Number(!b.active) || Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name));
  const live = rows.filter((r) => r.active);

  return (
    <>
      <h1 className="text-2xl font-semibold">Consumables</h1>
      <p className="mb-4 text-sm text-muted">The production store: screws, fevicol, thinner, paints and the like. Note what is received and used, and see what is running low.</p>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Items</p>
          <p className="text-2xl font-semibold tabular-nums">{live.length}</p>
        </div>
        <div className={`rounded-xl border p-3 ${live.some(isLow) ? "border-amber-300 bg-amber-50" : "border-border bg-surface"}`}>
          <p className="text-xs text-muted">Running low</p>
          <p className="text-2xl font-semibold tabular-nums">{live.filter(isLow).length}</p>
        </div>
      </div>

      <details className="mb-5 rounded-xl border border-border bg-surface" open={rows.length === 0}>
        <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ New item</summary>
        <div className="border-t border-border p-4">
          <NewConsumableForm />
        </div>
      </details>

      <ConsumableSheet items={rows} />
    </>
  );
}

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { NewSemiForm, SemiCard } from "./semi-forms";

export const metadata: Metadata = { title: "Semi-finished stock" };

const when = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

/** Half-made pieces in the factory. When finished, they are converted into a normal product's stock. */
export default async function SemiFinishedPage() {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const [items, branches] = await Promise.all([
    db.semiFinishedItem.findMany({
      orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
      include: { moves: { orderBy: { createdAt: "desc" }, take: 4 } },
    }),
    db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const live = items.filter((i) => i.active);
  const pieces = live.reduce((n, i) => n + i.quantity, 0);

  return (
    <>
      <h1 className="text-2xl font-semibold">Semi-finished stock</h1>
      <p className="mb-4 text-sm text-muted">Half-made pieces, with their own name and photo. When they are finished, convert them: they are added to a normal product&apos;s stock at a showroom and show in the stock list and the online store.</p>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Items</p>
          <p className="text-2xl font-semibold tabular-nums">{live.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Pieces in hand</p>
          <p className="text-2xl font-semibold tabular-nums">{pieces}</p>
        </div>
      </div>

      <details className="mb-5 rounded-xl border border-border bg-surface" open={items.length === 0}>
        <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ New semi-finished item</summary>
        <div className="border-t border-border p-4">
          <NewSemiForm />
        </div>
      </details>

      {items.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">Nothing here yet. Add the first item above.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((i) => (
            <SemiCard
              key={i.id}
              branches={branches}
              item={{
                id: i.id,
                name: i.name,
                note: i.note ?? "",
                imageUrl: i.imageUrl ?? "",
                quantity: i.quantity,
                active: i.active,
                history: i.moves.map((m) => ({ id: m.id, when: when(m.createdAt), text: `${m.change > 0 ? "+" : "−"}${Math.abs(m.change)}${m.note ? ` · ${m.note}` : ""}` })),
              }}
            />
          ))}
        </ul>
      )}
    </>
  );
}

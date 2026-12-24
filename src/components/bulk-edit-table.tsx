"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatINR } from "@/lib/format";
import type { StockGroup } from "@/lib/stock-sheet";
import { saveSellingPrices, setDiscountPercent } from "@/app/admin/(panel)/stock/price-actions";
import { saveStockChanges } from "@/app/seller/stock/actions";

const REASONS = [
  ["STOCK_COUNT", "Stock count / correction"],
  ["RECEIVED", "Received new pieces"],
  ["SOLD", "Sold"],
  ["DAMAGED", "Damaged"],
  ["OTHER", "Other (add a note)"],
] as const;

type Draft = { price?: string; qty?: string };

/**
 * Master admin bulk edit: selling price and one showroom's quantity for every row, saved together.
 * Quantity changes are logged with a reason, like any stock change.
 */
export function BulkEditTable({
  groups,
  branch,
  percent,
  doneHref,
}: {
  groups: StockGroup[];
  branch: { id: string; name: string };
  percent: number;
  doneHref: string;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("STOCK_COUNT");
  const [note, setNote] = useState("");
  const [pct, setPct] = useState(String(percent));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const rows = groups.flatMap((g) => g.rows);
  const qtyOf = (id: string) => rows.find((r) => r.variantId === id)?.qty[branch.id] ?? 0;
  const priceChanges = rows.filter((r) => {
    const v = drafts[r.variantId]?.price;
    return v !== undefined && v !== "" && Number(v) !== r.sellingPrice;
  });
  const qtyChanges = rows.filter((r) => {
    const v = drafts[r.variantId]?.qty;
    return v !== undefined && v !== "" && Number(v) !== r.qty[branch.id];
  });
  const invalid = Object.values(drafts).some((d) => (d.qty !== undefined && d.qty !== "" && !/^\d{1,6}$/.test(d.qty)) || (d.price !== undefined && d.price !== "" && !/^\d+(\.\d{1,2})?$/.test(d.price)));
  const count = new Set([...priceChanges, ...qtyChanges].map((r) => r.variantId)).size;
  const p = Math.min(90, Number(pct) || 0);

  const set = (id: string, patch: Draft) => setDrafts((all) => ({ ...all, [id]: { ...all[id], ...patch } }));

  function save() {
    setMsg(null);
    start(async () => {
      const done: string[] = [];
      if (priceChanges.length) {
        const res = await saveSellingPrices(priceChanges.map((r) => ({ variantId: r.variantId, price: Number(drafts[r.variantId].price) })));
        if (!res.ok) {
          setRowErrors(res.rows ?? {});
          setMsg({ ok: false, text: res.error });
          return;
        }
        done.push(`${res.saved} price${res.saved === 1 ? "" : "s"}`);
      }
      if (qtyChanges.length) {
        const res = await saveStockChanges({
          branchId: branch.id,
          reason,
          note: note.trim() || undefined,
          changes: qtyChanges.map((r) => ({ variantId: r.variantId, expected: qtyOf(r.variantId), quantity: Number(drafts[r.variantId].qty) })),
        });
        if (!res.ok) {
          setMsg({ ok: false, text: res.error });
          return;
        }
        done.push(`${res.saved} quantit${res.saved === 1 ? "y" : "ies"}`);
        if (res.conflicts.length) {
          setMsg({ ok: false, text: `Saved ${done.join(" and ")}. Someone else changed ${res.conflicts.join(", ")} meanwhile — check those and save again.` });
          setDrafts({});
          router.refresh();
          return;
        }
      }
      setDrafts({});
      setRowErrors({});
      setNote("");
      setMsg({ ok: true, text: `Saved ${done.join(" and ")}.` });
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No products match these filters.</p>;
  }

  const input = "w-full rounded-lg border bg-surface px-2 py-1.5 text-right tabular-nums";
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
        <label className="block">
          <span className="text-sm font-medium">Sellers may give up to</span>
          <span className="mt-1 flex items-center gap-2">
            <input value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} inputMode="numeric" className="w-20 rounded-lg border border-border bg-surface px-3 py-2 text-right text-sm" />
            <span className="text-sm">% off the price</span>
          </span>
        </label>
        <button
          type="button"
          disabled={pending || p === percent}
          onClick={() =>
            start(async () => {
              const res = await setDiscountPercent(p);
              setMsg(res.ok ? { ok: true, text: `Saved — sellers may give up to ${p}% off.` } : { ok: false, text: res.error });
            })
          }
          className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-50"
        >
          Save limit
        </button>
      </section>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
            <tr>
              <th className="px-2 py-2 sm:px-3">Product</th>
              <th className="hidden w-24 px-3 py-2 text-right sm:table-cell">MRP</th>
              <th className="w-24 px-2 py-2 text-right sm:w-32 sm:px-3">Price ₹</th>
              <th className="w-16 bg-amber-50 px-2 py-2 text-right sm:w-28 sm:px-3">
                Qty<span className="hidden sm:inline"> · {branch.name}</span>
              </th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.categoryId} className="divide-y divide-border">
              <tr className="bg-brand-soft/30">
                <td colSpan={4} className="px-2 py-1.5 sm:px-3 text-xs font-semibold uppercase tracking-wide text-muted">{g.categoryName}</td>
              </tr>
              {g.rows.map((r) => {
                const d = drafts[r.variantId] ?? {};
                const err = rowErrors[r.variantId];
                const priceChanged = d.price !== undefined && d.price !== "" && Number(d.price) !== r.sellingPrice;
                const qtyChanged = d.qty !== undefined && d.qty !== "" && Number(d.qty) !== r.qty[branch.id];
                return (
                  <tr key={r.variantId} className={err ? "bg-red-50" : ""}>
                    <td className="px-2 py-2 sm:px-3">
                      {/* Phones: a big photo instead of the name (tap it for the name); computers: photo and name. */}
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                        <span title={r.name} className="block aspect-square w-full max-w-28 shrink-0 overflow-hidden rounded-lg bg-brand-soft sm:h-10 sm:w-10 sm:rounded-md">
                          {r.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                            <img src={smallPhoto(r.imageUrl)} alt={r.name} loading="lazy" className="h-full w-full object-cover" />
                          ) : (
                            <span className="flex h-full items-center justify-center p-1 text-center text-[10px] leading-tight text-muted sm:hidden">{r.name}</span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="hidden break-words font-medium leading-snug sm:block">{r.name}</span>
                          <span className="block break-all text-xs text-muted">{[r.colorName, r.sku].filter(Boolean).join(" · ")}</span>
                          <span className="block text-xs text-muted sm:hidden">MRP {formatINR(r.mrp)}</span>
                          {err && <span className="block text-xs text-red-700">{err}</span>}
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 text-right tabular-nums text-muted sm:table-cell">{formatINR(r.mrp)}</td>
                    <td className="px-1 py-2 sm:px-3">
                      <input
                        value={d.price ?? String(r.sellingPrice)}
                        onChange={(e) => set(r.variantId, { price: e.target.value.replace(/[^\d.]/g, "") })}
                        inputMode="decimal"
                        aria-label={`Price for ${r.name} ${r.colorName}`}
                        className={`${input} ${priceChanged ? "border-brand bg-brand-soft font-semibold" : "border-border"}`}
                      />
                    </td>
                    <td className="bg-amber-50/40 px-1 py-2 sm:px-3">
                      <input
                        value={d.qty ?? String(r.qty[branch.id] ?? 0)}
                        onChange={(e) => set(r.variantId, { qty: e.target.value.replace(/[^\d]/g, "") })}
                        inputMode="numeric"
                        aria-label={`Quantity at ${branch.name} for ${r.name} ${r.colorName}`}
                        className={`${input} ${qtyChanged ? "border-brand bg-brand-soft font-semibold" : "border-border"}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>

      <div className="sticky bottom-[var(--tabbar-h,0px)] z-10 -mx-4 space-y-3 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur">
        {qtyChanges.length > 0 && (
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="space-y-1">
              <span className="block text-xs text-muted">Reason for the quantity change</span>
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-border bg-surface px-3 py-2">
                {REASONS.map(([v, label]) => (
                  <option key={v} value={v}>{label}</option>
                ))}
              </select>
            </label>
            <label className="min-w-48 flex-1 space-y-1">
              <span className="block text-xs text-muted">Note {reason === "OTHER" ? "(required)" : "(optional)"}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </label>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`text-sm ${msg ? (msg.ok ? "text-emerald-700" : "text-red-700") : "text-muted"}`} role="status">
            {msg?.text ?? (invalid ? "Check the numbers — whole numbers for quantity." : count ? `${count} row${count === 1 ? "" : "s"} changed` : "Change a price or quantity, then save.")}
          </p>
          <div className="flex gap-2">
            {count > 0 && (
              <button type="button" onClick={() => { setDrafts({}); setRowErrors({}); setMsg(null); }} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft">
                Undo
              </button>
            )}
            <Link href={doneHref} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft">Done</Link>
            <button type="button" disabled={pending || count === 0 || invalid} onClick={save} className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50">
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { smallPhoto } from "@/lib/photo-small";
import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StockGroup, StockRow } from "@/lib/stock-sheet";
import { saveStockChanges, type SaveStockResult } from "@/app/seller/stock/actions";
import { deleteProduct, setProductAvailability } from "@/app/admin/(panel)/stock/price-actions";

const AVAIL_LABEL: Record<StockRow["availability"], string> = {
  AVAILABLE: "Available",
  OUT_OF_STOCK: "Out of stock",
  NOT_AVAILABLE: "Not available",
};
const AVAIL_STYLE: Record<StockRow["availability"], string> = {
  AVAILABLE: "border-emerald-300 bg-emerald-50 text-emerald-800",
  OUT_OF_STOCK: "border-amber-300 bg-amber-50 text-amber-900",
  NOT_AVAILABLE: "border-stone-300 bg-stone-100 text-stone-600",
};

/** Master admin: a dropdown for the whole product. Everyone else: a badge when it isn't plain "Available". */
function AvailabilityControl({ row, editable }: { row: StockRow; editable: boolean }) {
  const [value, setValue] = useState(row.availability);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!editable) {
    return value === "AVAILABLE" ? null : (
      <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${AVAIL_STYLE[value]}`}>{AVAIL_LABEL[value]}</span>
    );
  }
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 print:hidden">
      <select
        value={value}
        disabled={pending}
        aria-label={`Availability of ${row.name}`}
        onChange={(e) => {
          const next = e.target.value as StockRow["availability"];
          if (next === "NOT_AVAILABLE" && !confirm(`Remove "${row.name}" from the website and the sellers' store?

Old quotations and invoices stay. You can switch it back to Available any time.`)) return;
          const prev = value;
          setValue(next);
          setError("");
          start(async () => {
            const res = await setProductAvailability(row.productId, next);
            if (!res.ok) {
              setValue(prev);
              setError(res.error);
            }
          });
        }}
        className={`rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-60 ${AVAIL_STYLE[value]}`}
      >
        {(Object.keys(AVAIL_LABEL) as StockRow["availability"][]).map((a) => (
          <option key={a} value={a}>{AVAIL_LABEL[a]}</option>
        ))}
      </select>
      <Link
        href={`/admin/products/${row.productId}`}
        className="whitespace-nowrap rounded-md border border-brand/40 px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
      >
        ✎ Edit
      </Link>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const typed = prompt(
            `Permanently delete "${row.name}" — all its colours, sizes, photos and stock?

This can't be undone. Type DELETE to confirm.`,
          );
          if (typed?.trim().toUpperCase() !== "DELETE") return;
          setError("");
          start(async () => {
            const res = await deleteProduct(row.productId);
            if (!res.ok) setError(res.error);
          });
        }}
        className="whitespace-nowrap rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        Delete
      </button>
      {pending && <span className="text-xs text-muted">Saving…</span>}
      {error && <span className="block w-full max-w-xs text-xs text-red-700">{error}</span>}
    </span>
  );
}

const REASONS = [
  ["STOCK_COUNT", "Stock count / correction"],
  ["RECEIVED", "Received new pieces"],
  ["SOLD", "Sold"],
  ["DAMAGED", "Damaged"],
  ["TRANSFER_IN", "Transfer in from another branch"],
  ["TRANSFER_OUT", "Transfer out to another branch"],
  ["OTHER", "Other (add a note)"],
] as const;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const money = (n: number) => inr.format(n);

type Props = {
  groups: StockGroup[];
  branches: { id: string; name: string }[];
  /** Branch whose column the viewer may edit (seller's own), or null. */
  editableBranchId: string | null;
  /** Master admin only: type new quantities. Sellers only see them (and send stock by challan). */
  canEditQty?: boolean;
  /** Master admin: stock value columns. */
  showValues: boolean;
  /** Seller: link each in-stock row to a new delivery challan. */
  transferBasePath?: string | null;
  /** Master admin: Available / Out of stock / Not available per product. */
  canSetAvailability?: boolean;
  /** Open in edit mode (master admin's "Edit quantities" button). */
  startEditing?: boolean;
};

export function StockTable({ groups, branches, editableBranchId, canEditQty = false, showValues, transferBasePath = null, canSetAvailability = false, startEditing = false }: Props) {
  const router = useRouter();
  const [editing, setEditingState] = useState(startEditing);
  // Leaving edit mode also drops ?edit=1, so the "Edit quantities" button comes back.
  const setEditing = (on: boolean) => {
    setEditingState(on);
    if (!on && startEditing) {
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      router.replace(url.pathname + url.search, { scroll: false });
    }
  };
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<string>("STOCK_COUNT");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<SaveStockResult | null>(null);
  const [pending, start] = useTransition();

  const canEdit = editableBranchId !== null && branches.some((b) => b.id === editableBranchId);
  const multiBranch = branches.length > 1;
  const rows = groups.flatMap((g) => g.rows);
  // The availability control sits on the first colour / size row of each product.
  const firstOfProduct = new Set(rows.filter((r, i) => rows.findIndex((x) => x.productId === r.productId) === i).map((r) => r.variantId));
  const availability = (r: StockRow) => (firstOfProduct.has(r.variantId) ? <AvailabilityControl row={r} editable={canSetAvailability} /> : null);
  const hidden = (r: StockRow) => r.availability === "NOT_AVAILABLE";
  const original = (variantId: string) => rows.find((r) => r.variantId === variantId)?.qty[editableBranchId ?? ""] ?? 0;
  const changed = Object.entries(drafts).filter(([id, v]) => v !== "" && Number(v) !== original(id));
  const invalid = Object.values(drafts).some((v) => v !== "" && !/^\d{1,6}$/.test(v));

  const minValue = (r: (typeof rows)[number]) => r.minSellingPrice ?? r.sellingPrice;
  const sum = (rs: typeof rows, fn: (r: (typeof rows)[number]) => number) => rs.reduce((a, r) => a + fn(r), 0);
  const missingMin = rows.some((r) => r.minSellingPrice === null && r.total > 0);

  function save() {
    start(async () => {
      const res = await saveStockChanges({
        changes: changed.map(([variantId, v]) => ({ variantId, expected: original(variantId), quantity: Number(v) })),
        reason,
        note: note.trim() || undefined,
        branchId: editableBranchId ?? undefined,
      });
      setResult(res);
      if (res.ok) {
        setDrafts({});
        setNote("");
        if (res.conflicts.length === 0) setEditing(false);
      }
    });
  }

  if (rows.length === 0) {
    return <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No products match these filters.</p>;
  }

  const showSend = transferBasePath !== null && canEdit && !editing;
  const qtyCols = branches.length + (multiBranch ? 1 : 0);
  const head = (
    <tr>
      <th className="w-14 px-3 py-2 print:w-10" />
      <th className="px-3 py-2">SKU</th>
      <th className="px-3 py-2">Product</th>
      {branches.map((b) => (
        <th key={b.id} className={`px-3 py-2 text-right ${b.id === editableBranchId && editing ? "bg-amber-50" : ""}`}>
          {multiBranch ? b.name.replace(/ Showroom$/, "") : "Qty"}
        </th>
      ))}
      {multiBranch && <th className="px-3 py-2 text-right">Total</th>}
      <th className="px-3 py-2 text-right">MRP</th>
      <th className="px-3 py-2 text-right">Selling</th>
      <th className="px-3 py-2 text-right">Min. selling</th>
      {showValues && <th className="px-3 py-2 text-right">MRP value</th>}
      {showValues && <th className="px-3 py-2 text-right">Min. selling value</th>}
      {showSend && <th className="px-3 py-2 print:hidden" />}
    </tr>
  );

  const totalsCells = (rs: typeof rows) => (
    <>
      {branches.map((b) => (
        <td key={b.id} className="px-3 py-2 text-right tabular-nums">{sum(rs, (r) => r.qty[b.id])}</td>
      ))}
      {multiBranch && <td className="px-3 py-2 text-right tabular-nums">{sum(rs, (r) => r.total)}</td>}
      <td colSpan={3} />
      {showValues && <td className="px-3 py-2 text-right tabular-nums">{money(sum(rs, (r) => r.total * r.mrp))}</td>}
      {showValues && <td className="px-3 py-2 text-right tabular-nums">{money(sum(rs, (r) => r.total * minValue(r)))}</td>}
      {showSend && <td className="print:hidden" />}
    </>
  );

  const qtyInput = (r: (typeof rows)[number], className: string) => {
    const draft = drafts[r.variantId];
    const isChanged = draft !== undefined && draft !== "" && Number(draft) !== r.qty[editableBranchId ?? ""];
    return (
      <input
        inputMode="numeric"
        aria-label={`New quantity for ${r.sku}`}
        value={draft ?? String(r.qty[editableBranchId ?? ""])}
        onChange={(e) => setDrafts((d) => ({ ...d, [r.variantId]: e.target.value.replace(/[^\d]/g, "") }))}
        onFocus={(e) => e.target.select()}
        className={`${className} rounded border text-right ${isChanged ? "border-amber-500 font-semibold" : "border-border"}`}
      />
    );
  };

  // Phones: one card per item instead of a wide table.
  const cards = (
    <div className="space-y-5 md:hidden print:hidden">
      {groups.map((g) => (
        <section key={g.categoryId}>
          <h3 className="mb-2 flex items-baseline justify-between gap-2 px-1 font-semibold">
            <span>
              {g.categoryName} <span className="text-sm font-normal text-muted">· {g.rows.length}</span>
            </span>
            <span className="text-xs font-normal text-muted">
              {multiBranch
                ? branches.map((b) => `${b.name.replace(/ Showroom$/, "")} ${sum(g.rows, (r) => r.qty[b.id])}`).join(" · ")
                : `${sum(g.rows, (r) => r.total)} pcs`}
            </span>
          </h3>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {g.rows.map((r) => {
              const draft = drafts[r.variantId];
              const isChanged = draft !== undefined && draft !== "" && Number(draft) !== r.qty[editableBranchId ?? ""];
              return (
                <li key={r.variantId} className={`flex gap-3 p-3 ${isChanged ? "bg-amber-50/60" : hidden(r) ? "bg-stone-100/70" : ""}`}>
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
                    {r.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                      <img src={smallPhoto(r.imageUrl)} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`font-medium leading-snug ${hidden(r) ? "text-muted" : ""}`}>{r.name}</p>
                    {availability(r)}
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      {r.colorName !== "Standard" && (
                        <span className="inline-flex items-center gap-1">
                          {r.colorHex && <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: r.colorHex }} />}
                          {r.colorName}
                        </span>
                      )}
                      <span className="break-all font-mono">{r.sku}</span>
                    </p>
                    <p className="mt-1 text-xs">
                      <span className="font-medium">{money(r.sellingPrice)}</span>
                      {r.mrp > r.sellingPrice && <span className="ml-1 text-muted line-through">{money(r.mrp)}</span>}
                      {r.minSellingPrice !== null && <span className="ml-2 text-muted">min {money(r.minSellingPrice)}</span>}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {branches.map((b) => {
                        const q = r.qty[b.id];
                        const editHere = editing && b.id === editableBranchId;
                        const label = multiBranch ? b.name.replace(/ Showroom$/, "") : "Qty";
                        return editHere ? (
                          <label key={b.id} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs ring-1 ring-amber-300">
                            {label}
                            {qtyInput(r, "w-16 px-2 py-1.5 text-base")}
                          </label>
                        ) : (
                          <span
                            key={b.id}
                            className={`rounded-full px-2.5 py-1 text-xs tabular-nums ring-1 ring-inset ${
                              q > 0 ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-stone-50 text-amber-700 ring-stone-200"
                            }`}
                          >
                            {label} <b>{q}</b>
                          </span>
                        );
                      })}
                      {showSend && r.qty[editableBranchId!] > 0 && (
                        <Link href={`${transferBasePath}?variant=${r.variantId}`} className="ml-auto rounded-lg px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft">
                          Send →
                        </Link>
                      )}
                    </div>
                    {showValues && r.total > 0 && (
                      <p className="mt-1.5 text-xs text-muted">
                        Value {money(r.total * r.mrp)} MRP · {money(r.total * minValue(r))} min
                        {r.minSellingPrice === null && "*"}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="rounded-xl border-2 border-foreground/15 bg-surface p-3 text-sm">
        <p className="font-semibold">Grand total · {rows.length} item{rows.length === 1 ? "" : "s"}</p>
        <p className="mt-1 text-muted">
          {branches.map((b) => `${b.name.replace(/ Showroom$/, "")} ${sum(rows, (r) => r.qty[b.id])}`).join(" · ")}
          {multiBranch && ` · Total ${sum(rows, (r) => r.total)}`}
        </p>
        {showValues && (
          <p className="mt-1 text-muted">
            Value {money(sum(rows, (r) => r.total * r.mrp))} MRP · {money(sum(rows, (r) => r.total * minValue(r)))} min
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div>
      {canEdit && canEditQty && (
        <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
          {!editing ? (
            canSetAvailability ? null : (
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setResult(null);
              }}
              className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
            >
              ✎ Edit quantities
            </button>
            )
          ) : (
            <p className="text-sm text-muted">
              Type the new quantity for your branch in the highlighted boxes, then save at the bottom.
            </p>
          )}
          {result?.ok && (
            <p className="text-sm text-emerald-700">
              Saved {result.saved} change{result.saved === 1 ? "" : "s"}.
              {result.conflicts.length > 0 && (
                <span className="text-amber-800">
                  {" "}
                  Not saved — changed by someone else meanwhile: {result.conflicts.join(", ")}. Check the new numbers and try again.
                </span>
              )}
            </p>
          )}
        </div>
      )}

      {cards}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block print:block print:overflow-visible print:rounded-none print:border-0">
        <table className="w-full min-w-[760px] text-sm print:min-w-0 print:text-[10px]">
          <thead className="border-b border-border bg-brand-soft/50 text-left text-muted print:bg-transparent print:text-black">
            {head}
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.categoryId}>
                <tr className="border-t border-border bg-stone-50 print:bg-transparent">
                  <td colSpan={3 + qtyCols + 3 + (showValues ? 2 : 0) + (showSend ? 1 : 0)} className="px-3 py-2 font-semibold">
                    {g.categoryName} <span className="font-normal text-muted">· {g.rows.length} item{g.rows.length === 1 ? "" : "s"}</span>
                  </td>
                </tr>
                {g.rows.map((r) => {
                  const draft = drafts[r.variantId];
                  const isChanged = draft !== undefined && draft !== "" && Number(draft) !== r.qty[editableBranchId ?? ""];
                  return (
                    <tr key={r.variantId} className={`border-t border-border break-inside-avoid ${isChanged ? "bg-amber-50/60" : hidden(r) ? "bg-stone-100/70 text-muted" : ""}`}>
                      <td className="px-3 py-1.5">
                        <div className="h-10 w-10 overflow-hidden rounded bg-brand-soft print:h-8 print:w-8">
                          {r.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                            <img src={smallPhoto(r.imageUrl)} alt="" className="h-full w-full object-cover" />
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 font-mono text-xs">{r.sku}</td>
                      <td className="min-w-72 px-3 py-1.5 print:min-w-0">
                        <span className="font-medium">{r.name}</span>
                        {r.colorName !== "Standard" && (
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                            <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: r.colorHex ?? "#ccc" }} />
                            {r.colorName}
                          </span>
                        )}
                        {availability(r)}
                      </td>
                      {branches.map((b) => {
                        const q = r.qty[b.id];
                        const editHere = editing && b.id === editableBranchId;
                        return (
                          <td key={b.id} className={`px-3 py-1.5 text-right tabular-nums ${editHere ? "bg-amber-50" : ""} ${q === 0 && !editHere ? "text-amber-700" : ""}`}>
                            {editHere ? (
                              qtyInput(r, "w-16 px-2 py-1")
                            ) : (
                              q
                            )}
                          </td>
                        );
                      })}
                      {multiBranch && <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{r.total}</td>}
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{money(r.mrp)}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{money(r.sellingPrice)}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                        {r.minSellingPrice === null ? <span className="text-muted">not set</span> : money(r.minSellingPrice)}
                      </td>
                      {showValues && <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{money(r.total * r.mrp)}</td>}
                      {showValues && (
                        <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                          {money(r.total * minValue(r))}
                          {r.minSellingPrice === null && r.total > 0 && "*"}
                        </td>
                      )}
                      {showSend && (
                        <td className="whitespace-nowrap px-3 py-1.5 text-right print:hidden">
                          {r.qty[editableBranchId!] > 0 && (
                            <Link href={`${transferBasePath}?variant=${r.variantId}`} className="text-xs font-medium text-brand hover:underline">
                              Send →
                            </Link>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                <tr className="border-t border-border text-muted">
                  <td colSpan={3} className="px-3 py-2 text-right text-xs uppercase tracking-wide">{g.categoryName} total</td>
                  {totalsCells(g.rows)}
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-foreground/20 font-semibold">
            <tr>
              <td colSpan={3} className="px-3 py-2.5 text-right">Grand total · {rows.length} item{rows.length === 1 ? "" : "s"}</td>
              {totalsCells(rows)}
            </tr>
          </tfoot>
        </table>
      </div>
      {showValues && missingMin && (
        <p className="mt-2 text-xs text-muted">* Minimum selling price not set yet — selling price used for the value.</p>
      )}

      {editing && (
        <div className="sticky bottom-[var(--tabbar-h,0px)] z-10 -mx-4 mt-4 flex flex-wrap items-end gap-3 border-t border-border bg-background/95 px-4 py-4 backdrop-blur md:-mx-8 md:px-8 print:hidden">
          <p className="text-sm font-medium">
            {changed.length} change{changed.length === 1 ? "" : "s"}
          </p>
          <label className="space-y-1 text-sm">
            <span className="block text-xs text-muted">Reason</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-border bg-surface px-3 py-2">
              {REASONS.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
          <label className="min-w-48 flex-1 space-y-1 text-sm">
            <span className="block text-xs text-muted">Note {reason === "OTHER" ? "(required)" : "(optional)"}</span>
            <input
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Monthly count, invoice no., booking no."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setDrafts({});
              setResult(null);
            }}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending || changed.length === 0 || invalid}
            onClick={save}
            className="rounded-lg bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60"
          >
            {pending ? "Saving…" : `Save ${changed.length || ""} change${changed.length === 1 ? "" : "s"}`}
          </button>
          {result && !result.ok && <p className="w-full text-sm text-red-700">{result.error}</p>}
        </div>
      )}
    </div>
  );
}

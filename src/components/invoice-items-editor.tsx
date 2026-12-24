"use client";

import { smallPhoto } from "@/lib/photo-small";
import { gstTotals } from "@/lib/gst";
import { useEffect, useRef, useState, useTransition } from "react";
import { formatINR } from "@/lib/format";
import type { SaleView } from "@/lib/sales";
import { changeInvoiceItems, searchInvoiceProducts, type InvoiceProductOption } from "@/app/seller/sales/change-items";

type NewLine = InvoiceProductOption & { qty: number; rate: string };

/**
 * The customer wants something else after the invoice: change quantities, remove products, add
 * others. Stock and factory orders follow on save; the invoice keeps its number.
 */
export function InvoiceItemsEditor({ sale, onDone }: { sale: SaleView; onDone: (message: string) => void }) {
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(sale.items.map((i) => [i.id, i.qty])));
  const [added, setAdded] = useState<NewLine[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<InvoiceProductOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const seq = useRef(0);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      const rows = await searchInvoiceProducts(sale.id, term).catch(() => []);
      if (n === seq.current) {
        setResults(rows);
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, sale.id]);

  const total = gstTotals(
    sale.items.reduce((s, i) => s + i.price * (qty[i.id] ?? 0), 0) + added.reduce((s, a) => s + (Number(a.rate) || 0) * a.qty, 0),
    sale.gstPercent,
  ).total; // with GST when the invoice has it
  const balance = Math.round((total - sale.paid) * 100) / 100;
  const stepper = (value: number, set: (n: number) => void, label: string) => (
    <div className="inline-flex items-center rounded-lg border border-border bg-surface">
      <button type="button" onClick={() => set(Math.max(0, value - 1))} className="px-3 py-1.5" aria-label={`Fewer ${label}`}>−</button>
      <span className="w-7 text-center text-sm tabular-nums">{value}</span>
      <button type="button" onClick={() => set(Math.min(99, value + 1))} className="px-3 py-1.5" aria-label={`More ${label}`}>+</button>
    </div>
  );

  function save() {
    setError("");
    setLineErrors({});
    start(async () => {
      const res = await changeInvoiceItems(sale.id, [
        ...sale.items.map((i) => ({ itemId: i.id, qty: qty[i.id] ?? 0 })),
        ...added.map((a) => ({ variantId: a.variantId, qty: a.qty, rate: Number(a.rate) || 0 })),
      ]);
      if (res.ok) onDone(res.message);
      else {
        setError(res.error);
        setLineErrors(res.lines ?? {});
      }
    });
  }

  return (
    <section className="space-y-4 rounded-xl border-2 border-amber-400 bg-amber-50/40 p-4 print:hidden">
      <div>
        <h2 className="font-semibold">Change products on {sale.invoiceNo ?? sale.bookingNo}</h2>
        <p className="text-sm text-muted">
          Set a quantity to 0 to remove a product. Removed pieces go back on the showroom stock; new ones come off it, and anything not in
          stock is sent to the factory.
        </p>
      </div>

      <ul className="space-y-2">
        {sale.items.map((i) => {
          const n = qty[i.id] ?? 0;
          return (
            <li key={i.id} className={`flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3 ${n === 0 ? "opacity-60" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${n === 0 ? "line-through" : ""}`}>{i.name}</p>
                <p className="text-xs text-muted">{[i.label, i.sku, `${formatINR(i.price)} each`].filter(Boolean).join(" · ")}</p>
                {n === 0 && <p className="text-xs font-medium text-red-700">Will be removed</p>}
              </div>
              {stepper(n, (v) => setQty((s) => ({ ...s, [i.id]: v })), i.name)}
              <span className="w-24 text-right text-sm font-medium tabular-nums">{formatINR(i.price * n)}</span>
            </li>
          );
        })}
        {added.map((a) => (
          <li key={a.variantId} className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50/60 p-3">
            {a.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={smallPhoto(a.imageUrl)} alt="" className="h-12 w-12 rounded object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                <span className="mr-1 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">New</span>
                {a.name}
              </p>
              <p className="text-xs text-muted">
                {[a.label, a.sku].filter(Boolean).join(" · ")} · {a.stockHere > 0 ? `${a.stockHere} in stock here` : "not in stock — will be made"}
              </p>
            </div>
            <label className="text-xs text-muted">
              Rate ₹
              <input
                inputMode="decimal"
                value={a.rate}
                onChange={(e) => setAdded((l) => l.map((x) => (x.variantId === a.variantId ? { ...x, rate: e.target.value.replace(/[^\d.]/g, "") } : x)))}
                onFocus={(e) => e.target.select()}
                className={`ml-1 w-24 rounded border bg-surface px-2 py-1 text-right text-sm text-foreground ${lineErrors[a.variantId] ? "border-red-500" : "border-border"}`}
              />
              <span className="block text-[11px]">Lowest {formatINR(a.floor)} · MRP {formatINR(a.mrp)}</span>
              {lineErrors[a.variantId] && <span className="block text-[11px] text-red-700">{lineErrors[a.variantId]}</span>}
            </label>
            {stepper(a.qty, (v) => setAdded((l) => (v === 0 ? l.filter((x) => x.variantId !== a.variantId) : l.map((x) => (x.variantId === a.variantId ? { ...x, qty: v } : x)))), a.name)}
            <span className="w-24 text-right text-sm font-medium tabular-nums">{formatINR((Number(a.rate) || 0) * a.qty)}</span>
          </li>
        ))}
      </ul>

      <div className="relative">
        <label className="block text-sm font-medium" htmlFor="invoice-add">Add a product</label>
        <input
          id="invoice-add"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim().length < 2) setResults([]);
          }}
          placeholder="Product name or SKU, e.g. SOF-0004"
          autoComplete="off"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
        {q.trim().length >= 2 && (
          <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg">
            {searching && results.length === 0 && <li className="p-3 text-sm text-muted">Searching…</li>}
            {!searching && results.length === 0 && <li className="p-3 text-sm text-muted">No products found.</li>}
            {results.map((r) => {
              const already = added.some((a) => a.variantId === r.variantId);
              return (
                <li key={r.variantId}>
                  <button
                    type="button"
                    disabled={already}
                    onClick={() => {
                      setAdded((l) => [...l, { ...r, qty: 1, rate: String(r.price) }]);
                      setQ("");
                      setResults([]);
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-brand-soft disabled:opacity-50"
                  >
                    {r.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={smallPhoto(r.imageUrl)} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="h-10 w-10 shrink-0 rounded bg-brand-soft" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{r.name}</span>
                      <span className="block text-xs text-muted">{[r.label, r.sku, r.stockHere > 0 ? `${r.stockHere} in stock` : "make to order"].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="tabular-nums">{already ? "Added" : formatINR(r.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-300 pt-3 text-sm">
        <p>
          New total <strong className="tabular-nums">{formatINR(total)}</strong> · received {formatINR(sale.paid)} ·{" "}
          <span className={balance < 0 ? "font-semibold text-red-700" : ""}>balance {formatINR(balance)}</span>
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => onDone("")} className="rounded-lg border border-border px-4 py-2 hover:bg-brand-soft">Cancel</button>
          <button type="button" disabled={pending} onClick={save} className="rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
            {pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}

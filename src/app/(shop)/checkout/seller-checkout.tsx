"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_QTY, clearCart, removeFromCart, setCartQty, useCart, type CartLine } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { stockNote } from "@/lib/make-check";
import { createQuotation, findCustomer, loadSellerCart, type SellerCartRow } from "@/app/seller/quotations/actions";
import { tenDigits } from "@/lib/mobile-input";

const r2 = (n: number) => Math.round(n * 100) / 100;
const field = "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm";
/** Products picked from the out-of-stock list, used instead of the store's cart. */
export type PickedLines = { lines: CartLine[]; setQty: (variantId: string, qty: number) => void; back: () => void };
type Edit = { rate: string; pct: string; amt: string };

/** The three ways to give a discount on a line — all kept in step. */
function fromRate(price: number, rate: number): Edit {
  return { rate: String(r2(rate)), pct: price > 0 ? String(r2(((price - rate) / price) * 100)) : "0", amt: String(r2(price - rate)) };
}

/**
 * Checkout for a seller: the cart picked from the store becomes a quotation for a customer.
 * Each line's rate can be lowered by % or ₹ — never below the master admin's limit.
 */
export function SellerCheckout({ branchName, picked }: { branchName: string; picked?: PickedLines }) {
  const router = useRouter();
  const cart = useCart();
  const lines = picked?.lines ?? cart;
  const outOfStock = picked !== undefined;
  const setQty = picked?.setQty ?? setCartQty;
  const remove = (id: string) => (picked ? picked.setQty(id, 0) : removeFromCart(id));
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const ids = useMemo(() => lines.map((l) => l.variantId).sort().join(","), [lines]);
  const [data, setData] = useState<{ ids: string; rows: Map<string, SellerCartRow>; percent: number } | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [billPct, setBillPct] = useState("");
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [known, setKnown] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    loadSellerCart(ids ? ids.split(",") : [], outOfStock)
      .then((res) => !cancelled && setData({ ids, rows: new Map(res.rows.map((r) => [r.variantId, r])), percent: res.percent }))
      .catch(() => !cancelled && setData({ ids, rows: new Map(), percent: 0 }));
    return () => {
      cancelled = true;
    };
  }, [ids, outOfStock]);

  const rows = data
    ? lines.flatMap((l) => {
        const row = data.rows.get(l.variantId);
        if (!row) return [];
        const e = edits[l.variantId] ?? fromRate(row.price, row.price);
        const rate = Number(e.rate);
        const msg = !(rate > 0)
          ? "Enter the rate."
          : rate < row.floor
            ? `Lowest allowed is ${formatINR(row.floor)}.`
            : row.mrp > 0 && rate > row.mrp
              ? `Above MRP (${formatINR(row.mrp)}).`
              : "";
        return [{ l, row, e, rate: rate > 0 ? rate : 0, msg: msg || serverErrors[l.variantId] || "" }];
      })
    : [];
  const priceTotal = rows.reduce((s, r) => s + r.row.price * r.l.qty, 0);
  const total = r2(rows.reduce((s, r) => s + r.rate * r.l.qty, 0));
  const discount = r2(priceTotal - total);
  const invalid = rows.some((r) => r.msg);

  const setEdit = (id: string, e: Edit) => {
    setEdits((all) => ({ ...all, [id]: e }));
    setServerErrors((s) => ({ ...s, [id]: "" }));
  };
  function onRate(row: SellerCartRow, text: string) {
    const t = text.replace(/[^\d.]/g, "");
    const rate = Number(t);
    setEdit(row.variantId, { ...fromRate(row.price, Number.isFinite(rate) ? rate : 0), rate: t });
  }
  function onPct(row: SellerCartRow, text: string) {
    const t = text.replace(/[^\d.]/g, "");
    const p = Math.min(100, Number(t) || 0);
    setEdit(row.variantId, { ...fromRate(row.price, row.price * (1 - p / 100)), pct: t });
  }
  function onAmt(row: SellerCartRow, text: string) {
    const t = text.replace(/[^\d.]/g, "");
    const a = Math.min(row.price, Number(t) || 0);
    setEdit(row.variantId, { ...fromRate(row.price, row.price - a), amt: t });
  }
  function applyBill() {
    const p = Math.min(100, Number(billPct) || 0);
    setEdits(Object.fromEntries(rows.map((r) => [r.l.variantId, fromRate(r.row.price, r2(r.row.price * (1 - p / 100)))])));
    setServerErrors({});
  }

  async function lookup() {
    const m = mobile.replace(/\D/g, "").slice(-10);
    if (m.length !== 10) return;
    const c = await findCustomer(m).catch(() => null);
    setKnown(Boolean(c));
    if (c) {
      setName((n) => n || c.name);
      setAddress((a) => a || c.address);
    }
  }

  function submit() {
    setError("");
    start(async () => {
      const res = await createQuotation({
        customer: { name, mobile, address },
        items: rows.map((r) => ({ variantId: r.l.variantId, qty: r.l.qty, rate: r.rate })),
        notes,
        outOfStock,
      });
      if (res.ok) {
        if (!picked) clearCart();
        router.push(`/seller/quotations/${res.id}?created=1`);
      } else {
        setError(res.error);
        setServerErrors(res.lines ?? {});
      }
    });
  }

  if (!hydrated || (data?.ids !== ids && rows.length === 0 && lines.length > 0)) return <p className="text-sm text-muted">Loading…</p>;
  if (rows.length === 0 && picked) {
    return (
      <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm">
        {lines.length ? "These products came into stock or are no longer sold. " : "Nothing picked. "}
        <button type="button" onClick={picked.back} className="font-medium text-brand underline">Pick products</button>
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6 text-center">
        <p className="font-medium">The cart is empty.</p>
        <p className="mt-1 text-sm text-muted">Pick the customer&apos;s products from the store, then come back here.</p>
        <Link href="/" className="mt-4 inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">Go to the store</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28">
      {/* Products and prices */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">1. Products and offer price</h2>
            <p className="text-xs text-muted">
              Lower a rate by % or ₹. The lowest allowed rate is set by the master admin
              {data && data.percent > 0 ? ` (up to ${data.percent}% off unless a product has its own minimum)` : ""}.
            </p>
          </div>
          <div className="flex items-end gap-2">
            <label className="block">
              <span className="text-xs text-muted">% off the whole bill</span>
              <input value={billPct} onChange={(e) => setBillPct(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="e.g. 5" className="mt-1 w-24 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
            </label>
            <button type="button" onClick={applyBill} className="rounded-lg border border-brand px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft">Apply</button>
          </div>
        </div>

        <ul className="mt-4 space-y-3">
          {rows.map(({ l, row, e, rate, msg }) => (
            <li key={l.variantId} className={`rounded-lg border p-3 ${msg ? "border-red-300" : "border-border"}`}>
              <div className="flex gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-brand-soft">
                  {row.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                    <img src={smallPhoto(row.imageUrl)} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{row.name}{row.label && ` · ${row.label}`}</p>
                    <button type="button" onClick={() => remove(l.variantId)} aria-label={`Remove ${row.name}`} className="rounded-md px-2 text-lg text-muted hover:bg-brand-soft">×</button>
                  </div>
                  <p className="text-xs text-muted">
                    {row.sku} · price {formatINR(row.price)}
                    {row.mrp > row.price && <> · MRP {formatINR(row.mrp)}</>} ·{" "}
                    {picked ? (
                      <span className="text-amber-800">not in stock</span>
                    ) : row.stockHere >= l.qty ? (
                      <span className="text-emerald-700">{row.stockHere} in stock at {branchName}</span>
                    ) : (
                      <span className="text-amber-800">{row.stockHere} in stock here — the rest is made to order</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[auto_repeat(3,minmax(0,1fr))_auto] sm:items-end">
                <div>
                  <span className="block text-xs text-muted">Qty</span>
                  <div className="mt-1 flex items-center">
                    <button type="button" onClick={() => setQty(l.variantId, Math.max(1, l.qty - 1))} aria-label="Fewer" className="h-10 w-10 rounded-l-lg border border-border text-lg hover:bg-brand-soft">−</button>
                    <span className="flex h-10 w-10 items-center justify-center border-y border-border tabular-nums">{l.qty}</span>
                    <button type="button" onClick={() => setQty(l.variantId, Math.min(MAX_QTY, l.qty + 1))} aria-label="More" className="h-10 w-10 rounded-r-lg border border-border text-lg hover:bg-brand-soft">+</button>
                  </div>
                </div>
                <label className="block">
                  <span className="block text-xs text-muted">% off</span>
                  <input value={e.pct} onChange={(ev) => onPct(row, ev.target.value)} onFocus={(ev) => ev.target.select()} inputMode="decimal" className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
                </label>
                <label className="block">
                  <span className="block text-xs text-muted">₹ off (each)</span>
                  <input value={e.amt} onChange={(ev) => onAmt(row, ev.target.value)} onFocus={(ev) => ev.target.select()} inputMode="decimal" className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
                </label>
                <label className="block">
                  <span className="block text-xs text-muted">Offer rate (each)</span>
                  <input value={e.rate} onChange={(ev) => onRate(row, ev.target.value)} onFocus={(ev) => ev.target.select()} inputMode="decimal" className={`mt-1 w-full rounded-lg border bg-amber-50 px-3 py-2 text-sm font-medium ${msg ? "border-red-500" : "border-amber-400"}`} />
                </label>
                <p className="text-right font-semibold tabular-nums sm:pb-2">{formatINR(rate * l.qty)}</p>
              </div>
              <p className={`mt-1 text-xs ${msg ? "text-red-700" : "text-muted"}`}>{msg || `Lowest allowed: ${formatINR(row.floor)}`}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm">
          {picked ? (
            <button type="button" onClick={picked.back} className="text-brand hover:underline">+ Add or change products</button>
          ) : (
            <Link href="/" className="text-brand hover:underline">+ Add more products from the store</Link>
          )}
        </p>
      </section>

      {/* Customer */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <h2 className="font-semibold">2. Customer</h2>
        {picked && <p className="mt-1 text-sm text-muted">Printed on the quotation: “{stockNote(null)}”</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Mobile number</span>
            <input value={mobile} onChange={(e) => setMobile(tenDigits(e.target.value))} onBlur={lookup} inputMode="numeric" placeholder="10-digit mobile" className={`mt-1 ${field}`} />
            {known && <span className="text-xs text-emerald-700">✓ Returning customer — details filled in</span>}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={`mt-1 ${field}`} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium">Address <span className="font-normal text-muted">(for delivery)</span></span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} className={`mt-1 ${field}`} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium">Note on the quotation <span className="font-normal text-muted">(optional)</span></span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="e.g. free delivery, fitting included" className={`mt-1 ${field}`} />
          </label>
        </div>
      </section>

      {/* Bottom bar */}
      <div className="sticky bottom-[var(--tabbar-h,0px)] z-20 -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur">
        {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="text-lg font-semibold tabular-nums">{formatINR(total)}</p>
            <p className="text-xs text-muted">
              {discount > 0 ? <>Discount {formatINR(discount)} on {formatINR(priceTotal)}</> : "No discount"}
            </p>
          </div>
          <button
            type="button"
            disabled={pending || invalid || !name.trim() || mobile.replace(/\D/g, "").length < 10}
            onClick={submit}
            className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
          >
            {pending ? "Saving…" : "Create quotation"}
          </button>
        </div>
      </div>
    </div>
  );
}

function noop() {
  return () => {};
}

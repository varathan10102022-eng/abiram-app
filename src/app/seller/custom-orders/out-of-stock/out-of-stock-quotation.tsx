"use client";

import Link from "next/link";
import { useState } from "react";
import { SellerCheckout } from "@/app/(shop)/checkout/seller-checkout";
import { MAX_QTY, type CartLine } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { smallPhoto } from "@/lib/photo-small";

type Option = { variantId: string; name: string; label: string; sku: string; category: string; imageUrl: string | null; price: number };

/** Step 1: pick from the out-of-stock list. Step 2: the usual quotation form with only those products. */
export function OutOfStockQuotation({ options, branchName }: { options: Option[]; branchName: string }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [quoting, setQuoting] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  function setQty(variantId: string, qty: number) {
    const n = Math.max(0, Math.min(qty, MAX_QTY));
    setLines((all) =>
      all.some((l) => l.variantId === variantId)
        ? all.map((l) => (l.variantId === variantId ? { variantId, qty: n } : l)).filter((l) => l.qty > 0)
        : n > 0 ? [...all, { variantId, qty: n }] : all,
    );
  }
  function show(quote: boolean) {
    setQuoting(quote);
    window.scrollTo(0, 0);
  }

  if (options.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm">
        There are no out-of-stock products. <Link href="/shop" className="font-medium text-brand underline">Open the store</Link>
      </p>
    );
  }

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = options.filter((o) => {
    const text = `${o.name} ${o.label} ${o.sku} ${o.category}`.toLowerCase();
    return (!category || o.category === category) && words.every((w) => text.includes(w));
  });
  const pieces = lines.reduce((n, l) => n + l.qty, 0);
  const step = "h-10 w-10 border border-border text-lg hover:bg-brand-soft";

  return (
    <>
      {/* Kept on the page while picking more, so the customer's details aren't lost. */}
      <div hidden={!quoting}>
        <SellerCheckout branchName={branchName} picked={{ lines, setQty, back: () => show(false) }} />
      </div>

      <div hidden={quoting}>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <input
            type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or SKU" aria-label="Search products"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="rounded-lg border border-border bg-surface px-3 py-2.5 text-sm">
            <option value="">All categories</option>
            {[...new Set(options.map((o) => o.category))].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        <ul className="mt-4 grid gap-3 pb-6 md:grid-cols-2">
          {found.map((o) => {
            const qty = lines.find((l) => l.variantId === o.variantId)?.qty ?? 0;
            const title = [o.name, o.label].filter(Boolean).join(" · ");
            return (
              <li key={o.variantId} className={`flex gap-3 rounded-xl border bg-surface p-3 ${qty ? "border-brand ring-1 ring-brand" : "border-border"}`}>
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-brand-soft">
                  {o.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                    <img src={smallPhoto(o.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">{title}</p>
                  <p className="text-xs text-muted">{o.sku} · <span className="text-amber-800">not in stock</span></p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold tabular-nums">{formatINR(o.price)}</span>
                    {qty === 0 ? (
                      <button type="button" onClick={() => setQty(o.variantId, 1)} aria-label={`Add ${title}`} className="h-10 rounded-lg border border-brand px-5 text-sm font-medium text-brand hover:bg-brand-soft">
                        Add
                      </button>
                    ) : (
                      <span className="flex items-center">
                        <button type="button" onClick={() => setQty(o.variantId, qty - 1)} aria-label={`Fewer ${title}`} className={`${step} rounded-l-lg`}>−</button>
                        <span className="flex h-10 w-10 items-center justify-center border-y border-border tabular-nums">{qty}</span>
                        <button type="button" onClick={() => setQty(o.variantId, qty + 1)} aria-label={`More ${title}`} className={`${step} rounded-r-lg`}>+</button>
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {found.length === 0 && <p className="pb-6 text-sm text-muted">Nothing found. A product that is in stock is in the store, not here.</p>}

        {pieces > 0 && (
          <div className="sticky bottom-[var(--tabbar-h,0px)] z-20 -mx-4 flex items-center justify-between gap-3 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur">
            <p className="text-sm font-medium">{pieces} {pieces === 1 ? "piece" : "pieces"} picked</p>
            <button type="button" onClick={() => show(true)} className="rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-strong">
              Make the quotation
            </button>
          </div>
        )}
      </div>
    </>
  );
}

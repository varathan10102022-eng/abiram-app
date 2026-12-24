"use client";

import { smallPhoto } from "@/lib/photo-small";
import Link from "next/link";
import { MAX_QTY, removeFromCart, setCartQty, useCartAccount } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { makeTimeText } from "@/lib/made-to-order";
import { useCartItems } from "@/components/shop/use-cart-items";
import { useCartWords } from "@/lib/seller-view";

/** "Your cart", or "Customer's list" for a seller. */
export function CartTitle() {
  return <h1 className="mb-6 text-2xl font-semibold">{useCartWords().title}</h1>;
}

export function CartView() {
  const { lines, rows, total, savings, loading, removed } = useCartItems();
  const words = useCartWords();
  const who = useCartAccount();

  if (who === "guest") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
        <p className="text-lg font-semibold">Sign in to see your cart</p>
        <p className="mt-1 text-sm text-muted">Your cart is saved to your account, so it&apos;s the same on your phone and computer.</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/signup?next=/cart" className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">Create account</Link>
          <Link href="/login?next=/cart" className="rounded-lg border border-brand px-5 py-2.5 text-sm font-medium text-brand hover:bg-brand-soft">Sign in</Link>
        </div>
      </div>
    );
  }
  if (who === null) return <p className="text-sm text-muted">Loading…</p>;

  if (lines.length === 0 && !loading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center">
        {removed > 0 && <p className="mb-3 text-sm text-amber-800">Items that are no longer available were removed.</p>}
        <p className="text-muted">{words.empty}</p>
        <Link href="/shop" className="mt-4 inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">
          Browse furniture
        </Link>
      </div>
    );
  }
  if (loading) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        {removed > 0 && (
          <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            Some items are no longer available and were removed from {words.yourCart}.
          </p>
        )}
        {rows.map((r) => (
          <div key={r.variantId} className="flex gap-4 rounded-2xl border border-border bg-surface p-3">
            <Link href={`/products/${r.productId}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-brand-soft">
              {r.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={smallPhoto(r.imageUrl)} alt="" className="h-full w-full object-cover" />
              )}
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <Link href={`/products/${r.productId}`} className="font-medium hover:text-brand">{r.name}</Link>
              {r.label && <p className="text-sm text-muted">{r.label}</p>}
              {r.makeDays !== null && (
                <p className="text-xs font-medium text-amber-800">Made to order · {makeTimeText(r.makeDays)}</p>
              )}
              {r.stockOnly && r.qty > r.inStock && (
                <p className="text-xs font-medium text-red-700">Only {r.inStock} left — please lower the quantity.</p>
              )}
              <p className="mt-1 text-sm">
                {formatINR(r.price)}
                {r.mrp > r.price && <span className="ml-2 text-muted line-through">{formatINR(r.mrp)}</span>}
              </p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="inline-flex items-center rounded-lg border border-border">
                  <button type="button" onClick={() => setCartQty(r.variantId, r.qty - 1)} className="px-3 py-1" aria-label={`Fewer ${r.name}`}>−</button>
                  <span className="w-8 text-center text-sm tabular-nums">{r.qty}</span>
                  <button
                    type="button"
                    onClick={() => setCartQty(r.variantId, r.qty + 1)}
                    disabled={r.qty >= MAX_QTY}
                    className="px-3 py-1 disabled:opacity-40"
                    aria-label={`More ${r.name}`}
                  >
                    +
                  </button>
                </div>
                <span className="font-semibold tabular-nums">{formatINR(r.price * r.qty)}</span>
                <button type="button" onClick={() => removeFromCart(r.variantId)} className="text-sm text-muted hover:text-red-700">
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <aside className="h-fit space-y-3 rounded-2xl border border-border bg-surface p-5 lg:sticky lg:top-20">
        <div className="flex justify-between text-sm">
          <span className="text-muted">Items</span>
          <span>{rows.reduce((n, r) => n + r.qty, 0)}</span>
        </div>
        {savings > 0 && (
          <div className="flex justify-between text-sm text-emerald-700">
            <span>You save</span>
            <span>{formatINR(savings)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-3 text-lg font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatINR(total)}</span>
        </div>
        <p className="text-xs text-muted">Delivery charges, if any, are confirmed on the call.</p>
        <Link href="/checkout" className="block rounded-lg bg-brand px-5 py-3 text-center font-medium text-white hover:bg-brand-strong">
          {words.checkout}
        </Link>
        <Link href="/shop" className="block text-center text-sm text-brand hover:underline">{words.more}</Link>
      </aside>
    </div>
  );
}

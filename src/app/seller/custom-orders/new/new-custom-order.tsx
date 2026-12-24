"use client";

import Link from "next/link";
import { useState } from "react";
import { CustomOrderForm, EMPTY_CUSTOM_ORDER, type CustomCategory } from "../custom-order-form";

/** First question: is it one of our products? Yes → the store's product list, as usual. No → the custom order form. */
export function NewCustomOrder({ categories, like }: { categories: CustomCategory[]; like: { categoryId: string; notes: string } | null }) {
  const [ours, setOurs] = useState<boolean | null>(like ? false : null);
  const choice = (active: boolean) => `rounded-2xl border p-4 text-left ${active ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-surface hover:border-brand"}`;
  return (
    <div className="max-w-3xl space-y-6">
      {!like && (
        <fieldset>
          <legend className="mb-3 text-lg font-semibold">Is it one of our old products?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" aria-pressed={ours === true} onClick={() => setOurs(true)} className={choice(ours === true)}>
              <span className="block font-medium">Yes, we have made it before</span>
              <span className="mt-0.5 block text-sm text-muted">Pick from the products that are not in stock.</span>
            </button>
            <button type="button" aria-pressed={ours === false} onClick={() => setOurs(false)} className={choice(ours === false)}>
              <span className="block font-medium">No, it is a new product</span>
              <span className="mt-0.5 block text-sm text-muted">Enter the size, photos and signed measurement.</span>
            </button>
          </div>
        </fieldset>
      )}
      {ours === true && (
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-sm">
            Pick the product and make the quotation. It says the product is not in stock and the production time comes after the customer confirms.
          </p>
          <Link href="/seller/custom-orders/out-of-stock" className="mt-4 inline-block rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-strong">
            See out-of-stock products
          </Link>
        </div>
      )}
      {ours === false && <CustomOrderForm orderId={null} categories={categories} initial={like ? { ...EMPTY_CUSTOM_ORDER, ...like } : EMPTY_CUSTOM_ORDER} />}
    </div>
  );
}

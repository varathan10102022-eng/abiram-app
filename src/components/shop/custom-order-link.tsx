"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSellerView } from "@/lib/seller-view";

/** Out-of-stock product: a seller can have one like it made; everyone else sees `children`. */
export function CustomOrderLink({ productId, className, children }: { productId: string; className: string; children: ReactNode }) {
  const seller = useSellerView();
  if (!seller) return children;
  return (
    <Link href={`/seller/custom-orders/new?like=${productId}`} className={className}>
      Order from production
    </Link>
  );
}

/** At the end of the store's lists, for sellers: the customer wants something we don't have. */
export function CustomOrderCard() {
  const seller = useSellerView();
  if (!seller) return null;
  return (
    <section className="mt-10 rounded-2xl border border-border bg-brand-soft p-5 text-center">
      <h2 className="text-lg font-semibold">Customer wants something else?</h2>
      <p className="mt-1 text-sm text-muted">Send it to production with a reference photo and the signed measurements.</p>
      <Link href="/seller/custom-orders/new" className="mt-4 inline-block rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-strong">
        Create a custom order
      </Link>
    </section>
  );
}

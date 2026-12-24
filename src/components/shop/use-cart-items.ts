"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { loadCart } from "@/app/(shop)/actions";
import { removeFromCart, useCart } from "@/lib/cart";
import type { CartItemView } from "@/lib/shop";

export type CartRow = CartItemView & { qty: number };

/** Cart lines joined with current server details. Items no longer sold are dropped from the cart. */
export function useCartItems() {
  const lines = useCart();
  const ids = useMemo(() => lines.map((l) => l.variantId).sort().join(","), [lines]);
  const [details, setDetails] = useState<Map<string, CartItemView> | null>(null);
  const [removed, setRemoved] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const wanted = ids ? ids.split(",") : [];
    loadCart(wanted)
      .then((items) => {
        if (cancelled) return;
        const map = new Map(items.map((i) => [i.variantId, i]));
        const gone = wanted.filter((id) => !map.has(id));
        if (gone.length) {
          gone.forEach(removeFromCart);
          setRemoved((n) => n + gone.length);
        }
        setDetails(map);
      })
      .catch(() => !cancelled && setDetails(new Map()));
    return () => {
      cancelled = true;
    };
  }, [ids]);

  const rows: CartRow[] = details
    ? lines.flatMap((l) => {
        const d = details.get(l.variantId);
        return d ? [{ ...d, qty: l.qty }] : [];
      })
    : [];
  const total = rows.reduce((s, r) => s + r.price * r.qty, 0);
  const savings = rows.reduce((s, r) => s + Math.max(0, r.mrp - r.price) * r.qty, 0);
  // Until hydrated the browser cart can't be read; don't flash "cart is empty".
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return { lines, rows, total, savings, loading: !hydrated || (details === null && lines.length > 0), removed };
}

function noopSubscribe() {
  return () => {};
}

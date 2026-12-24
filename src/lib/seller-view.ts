"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Whether a seller is using the store. For a seller the cart is the customer's list: the products the
 * customer picked at the showroom, which become a quotation at checkout. The shop layout sets this
 * once it knows who is signed in; until then (and for everyone else) the store reads as a shop.
 */
let seller = false;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useSellerView() {
  return useSyncExternalStore(subscribe, () => seller, () => false);
}

/** Rendered by the shop layout. */
export function SellerViewFlag({ on }: { on: boolean }) {
  useEffect(() => {
    if (seller === on) return;
    seller = on;
    listeners.forEach((fn) => fn());
  }, [on]);
  return null;
}

/** Wording that differs between the shop and a seller's customer list. */
export function useCartWords() {
  const s = useSellerView();
  return {
    add: s ? "Add to list" : "Add to cart",
    cart: s ? "Customer list" : "Cart",
    yourCart: s ? "the customer's list" : "your cart",
    view: s ? "View list" : "View cart",
    title: s ? "Customer's list" : "Your cart",
    empty: s ? "No products on the list yet. Add the products the customer picks." : "Your cart is empty.",
    checkout: s ? "Make quotation" : "Proceed to checkout",
    buyNow: s ? "Add & make quotation" : "Buy now",
    more: s ? "Add more products" : "Continue shopping",
  };
}

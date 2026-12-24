"use client";

import { useEffect } from "react";
import { setCartAccount, type CartAccount, type CartLine } from "@/lib/cart";

/** Rendered by the site header once it knows who is signed in: loads a customer's saved cart. */
export function CartAccountSync({ account, saved }: { account: CartAccount; saved?: CartLine[] }) {
  const key = account.kind === "customer" ? account.userId : account.kind;
  useEffect(() => {
    setCartAccount(account, saved);
    // Only when the person changes; a customer's saved cart is loaded once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

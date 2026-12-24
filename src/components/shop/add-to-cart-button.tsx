"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addToCart, signupHref, useCanUseCart } from "@/lib/cart";
import { useCartWords } from "@/lib/seller-view";

/** One-click add for products with a single option. */
export function AddToCartButton({ variantId, className = "" }: { variantId: string; className?: string }) {
  const [added, setAdded] = useState(false);
  const words = useCartWords();
  const router = useRouter();
  const canUse = useCanUseCart();
  return (
    <button
      type="button"
      onClick={() => {
        if (!canUse) return router.push(signupHref()); // visitors create an account first
        addToCart(variantId, 1);
        setAdded(true);
        setTimeout(() => setAdded(false), 1500);
      }}
      className={`rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-strong ${className}`}
    >
      {added ? "Added ✓" : words.add}
    </button>
  );
}

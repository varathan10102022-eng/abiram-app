"use client";

import Link from "next/link";
import { useCartCount } from "@/lib/cart";
import { useCartWords } from "@/lib/seller-view";

export function CartButton() {
  const count = useCartCount();
  const words = useCartWords();
  return (
    <Link
      href="/cart"
      className="relative inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft"
      aria-label={`${words.cart}, ${count} item${count === 1 ? "" : "s"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="10" cy="20" r="1.4" />
        <circle cx="17" cy="20" r="1.4" />
      </svg>
      <span className="hidden sm:inline">{words.cart}</span>
      {count > 0 && (
        <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-brand px-1.5 text-center text-xs font-semibold leading-5 text-white">
          {count}
        </span>
      )}
    </Link>
  );
}

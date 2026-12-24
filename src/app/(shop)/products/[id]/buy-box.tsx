"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_QTY, addToCart, signupHref, useCanUseCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { useCartWords } from "@/lib/seller-view";
import { makeTimeText } from "@/lib/made-to-order";
import { CustomOrderLink } from "@/components/shop/custom-order-link";

export type BuyOption = {
  variantId: string;
  colorName: string;
  colorHex: string | null;
  sizeLabel: string;
  label: string;
  price: number;
  mrp: number;
  inStockAt: string[];
};

export function BuyBox({
  productId,
  options,
  productName,
  onColourChange,
  soldOut = false,
  makeDays = null,
}: {
  productId: string;
  options: BuyOption[];
  productName: string;
  onColourChange?: (colour: string) => void;
  soldOut?: boolean;
  makeDays?: number | null;
}) {
  const router = useRouter();
  const words = useCartWords();
  const canUse = useCanUseCart();
  const colours = [...new Set(options.map((o) => o.colorName))];
  const sizes = [...new Set(options.map((o) => o.sizeLabel))];
  const hasColours = colours.length > 1 || (colours[0] && colours[0] !== "Standard");
  const hasSizes = sizes.length > 1 || Boolean(sizes[0]);

  const [colour, setColour] = useState(options[0]?.colorName ?? "");
  const [size, setSize] = useState(options[0]?.sizeLabel ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const selected =
    options.find((o) => o.colorName === colour && o.sizeLabel === size) ??
    options.find((o) => o.colorName === colour) ??
    options[0];
  if (!selected) return null;
  const off = selected.mrp > selected.price ? Math.round(((selected.mrp - selected.price) / selected.mrp) * 100) : 0;
  // None of this colour / size in any showroom: made to order if we make it, otherwise can't be ordered.
  const madeToOrder = !soldOut && selected.inStockAt.length === 0 && makeDays !== null;
  // Marked "Out of stock" by the master admin, or a bought-in colour / size with no pieces left.
  const unavailable = soldOut || (selected.inStockAt.length === 0 && makeDays === null);
  const colourEmpty = (c: string) => makeDays === null && options.filter((o) => o.colorName === c).every((o) => o.inStockAt.length === 0);
  const sizesForColour = new Set(options.filter((o) => o.colorName === colour).map((o) => o.sizeLabel));

  function add() {
    if (!canUse) return router.push(signupHref()); // visitors create an account first
    addToCart(selected.variantId, qty);
    setAdded(true);
  }

  return (
    <div className="mt-3">
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="text-3xl font-semibold">{formatINR(selected.price)}</span>
        {off > 0 && (
          <>
            <span className="text-muted line-through">{formatINR(selected.mrp)}</span>
            <span className="font-medium text-emerald-700">{off}% off</span>
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>

      {hasColours && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">
            Colour: <span className="font-normal text-muted">{colour}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {colours.map((c) => {
              const hex = options.find((o) => o.colorName === c)?.colorHex;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColour(c);
                    onColourChange?.(c);
                    if (!options.some((o) => o.colorName === c && o.sizeLabel === size)) {
                      setSize(options.find((o) => o.colorName === c)?.sizeLabel ?? "");
                    }
                    setAdded(false);
                  }}
                  aria-pressed={c === colour}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                    c === colour ? "border-brand bg-brand-soft" : "border-border bg-surface hover:bg-brand-soft"
                  }`}
                >
                  {hex && <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: hex }} />}
                  <span className={colourEmpty(c) ? "text-muted line-through" : ""}>{c}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {hasSizes && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">Size</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const o = options.find((x) => x.colorName === colour && x.sizeLabel === s);
              const disabled = !sizesForColour.has(s);
              return (
                <button
                  key={s || "default"}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setSize(s);
                    setAdded(false);
                  }}
                  aria-pressed={s === size}
                  className={`rounded-lg border px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
                    s === size ? "border-brand bg-brand-soft" : "border-border bg-surface hover:bg-brand-soft"
                  }`}
                >
                  <span className="block font-medium">{s || "Standard"}</span>
                  {o && <span className="block text-xs text-muted">{formatINR(o.price)}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {unavailable ? (
        <>
          <p className="mt-5 rounded-lg bg-stone-100 px-4 py-3 text-sm text-stone-700 ring-1 ring-stone-200">
            <span className="font-semibold">Out of stock right now.</span> Call or visit a showroom to ask when it will be back.
          </p>
          <CustomOrderLink productId={productId} className="mt-4 block rounded-lg bg-brand px-5 py-3 text-center font-medium text-white hover:bg-brand-strong">
            {null}
          </CustomOrderLink>
        </>
      ) : (
      <>
      {madeToOrder ? (
        <p className="mt-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <span className="font-semibold">Not in stock right now — made to order.</span> We make it for you in our workshop; it
          takes {makeTimeText(makeDays)}. The showroom will confirm the delivery date when they call you.
        </p>
      ) : (
        <p className="mt-5 text-sm text-emerald-700">In stock at {selected.inStockAt.join(" and ")}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-lg border border-border bg-surface">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 text-lg" aria-label="Fewer">−</button>
          <span className="w-8 text-center tabular-nums" aria-live="polite">{qty}</span>
          <button type="button" onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))} className="px-3 py-2 text-lg" aria-label="More">+</button>
        </div>
        <button type="button" onClick={add} className="flex-1 rounded-lg bg-brand px-5 py-3 font-medium text-white hover:bg-brand-strong">
          {words.add}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!canUse) return router.push(signupHref());
            addToCart(selected.variantId, qty);
            router.push("/checkout");
          }}
          className="flex-1 rounded-lg border border-brand px-5 py-3 font-medium text-brand hover:bg-brand-soft"
        >
          {words.buyNow}
        </button>
      </div>

      {!canUse && (
        <p className="mt-3 text-sm text-muted">
          <Link href="/signup" className="font-medium text-brand underline">Create a free account</Link> to add products to your cart.
          Already have one? <Link href="/login" className="font-medium text-brand underline">Sign in</Link>
        </p>
      )}

      {added && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200" role="status">
          Added {qty} × {productName}
          {selected.label && selected.label !== "Standard" ? ` (${selected.label})` : ""} to {words.yourCart}.{" "}
          <Link href="/cart" className="font-medium underline">{words.view}</Link>
        </p>
      )}

      {/* Phones: price and Add to cart always within thumb reach. */}
      <div className="h-20 md:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-[var(--tabbar-h,0px)] z-20 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-lg font-semibold tabular-nums">{formatINR(selected.price * qty)}</p>
            <p className="truncate text-xs text-muted">
              {qty > 1 ? `${qty} × ` : ""}
              {selected.label && selected.label !== "Standard" ? selected.label : productName}
            </p>
          </div>
          {added ? (
            <Link href="/cart" className="rounded-lg border border-brand px-4 py-3 text-sm font-medium text-brand">
              {words.view} ✓
            </Link>
          ) : (
            <button type="button" onClick={add} className="rounded-lg bg-brand px-5 py-3 text-sm font-medium text-white active:bg-brand-strong">
              {words.add}
            </button>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}

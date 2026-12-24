"use client";

import { useState, type ReactNode } from "react";
import { BuyBox, type BuyOption } from "./buy-box";
import { Gallery } from "./gallery";

type Photo = { id: string; url: string; variantId: string | null };

/** Gallery + buy box: picking a colour shows that colour's photos first. */
export function ProductView({
  id,
  name,
  photos,
  options,
  soldOut = false,
  makeDays = null,
  children,
}: {
  id: string;
  name: string;
  photos: Photo[];
  options: BuyOption[];
  /** Marked "Out of stock" by the master admin: shown, but can't be ordered. */
  soldOut?: boolean;
  /** Made by us: out-of-stock colours / sizes can still be ordered, made in about this many days. */
  makeDays?: number | null;
  children: ReactNode;
}) {
  const [colour, setColour] = useState(options[0]?.colorName ?? "");
  const variantsOfColour = new Set(options.filter((o) => o.colorName === colour).map((o) => o.variantId));
  const first = photos.findIndex((p) => p.variantId && variantsOfColour.has(p.variantId));

  return (
    <div className="grid gap-8 md:grid-cols-2 [&>*]:min-w-0">
      {/* Remount per colour so the gallery opens on that colour's first photo. */}
      <Gallery key={colour} photos={photos} name={name} start={Math.max(0, first)} />
      <div>
        <h1 className="text-2xl font-semibold">{name}</h1>
        <BuyBox productId={id} options={options} productName={name} onColourChange={setColour} soldOut={soldOut} makeDays={makeDays} />
        {children}
      </div>
    </div>
  );
}

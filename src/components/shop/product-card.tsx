import { smallPhoto } from "@/lib/photo-small";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { formatINR, toNumber } from "@/lib/format";
import { makeTimeText } from "@/lib/made-to-order";
import { AddToCartButton } from "./add-to-cart-button";
import { CustomOrderLink } from "./custom-order-link";

/** What a product card needs from the database — use with `include`. */
export const PRODUCT_CARD_INCLUDE = {
  stock: { include: { branch: true } },
  variants: { orderBy: { sortOrder: "asc" } },
  images: { where: { isPrimary: true }, take: 1 },
} satisfies Prisma.ProductInclude;

export type CardProduct = Prisma.ProductGetPayload<{ include: typeof PRODUCT_CARD_INCLUDE }>;

export function ProductCard({ p, badge }: { p: CardProduct; badge?: string }) {
  const mrp = toNumber(p.mrp);
  const price = toNumber(p.sellingPrice);
  const off = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  // Sized products: the product price is the lowest size's price.
  const sized = p.variants.some((v) => v.sizeLabel);
  const sizeCount = new Set(p.variants.map((v) => v.sizeLabel)).size;
  const colours = [...new Map(p.variants.map((v) => [v.colorName.toLowerCase(), v])).values()];
  // "Standard" = no real colour choice: show no swatch.
  const plain = colours.length === 1 && colours[0].colorName === "Standard";
  const inStock = p.stock.filter((s) => s.quantity > 0);
  const branches = [...new Set(inStock.map((s) => s.branch.city))];
  const units = inStock.reduce((n, s) => n + s.quantity, 0);
  const url = `/products/${p.id}`;
  // None in any showroom: we make it to order if it's our own product; bought-in products can't be ordered.
  const madeToOrder = p.availability === "AVAILABLE" && units === 0 && p.madeByUs;
  // Marked by the master admin, or a bought-in product with no pieces left.
  const soldOut = p.availability === "OUT_OF_STOCK" || (units === 0 && !madeToOrder);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface card-shadow">
      <Link href={url} className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-brand-soft">
        {p.images[0] && (
          // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
          <img src={smallPhoto(p.images[0].url)} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
        )}
        <span className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {badge && <span className="rounded-full bg-brand px-2.5 py-1 text-xs font-medium text-white shadow">{badge}</span>}
          {soldOut && <span className="rounded-full bg-stone-700 px-2.5 py-1 text-xs font-semibold text-white shadow">Out of stock</span>}
          {madeToOrder && <span className="rounded-full bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white shadow">Made to order</span>}
          {off > 0 && !soldOut && <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white shadow">Save {off}%</span>}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-medium">
          <Link href={url} className="hover:text-brand">{p.name}</Link>
        </h3>
        <p className="text-sm text-muted">{[p.type, p.size, p.material].filter(Boolean).join(" · ")}</p>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-semibold">
            {sized && <span className="text-sm font-normal text-muted">from </span>}
            {formatINR(price)}
          </span>
          {off > 0 && <span className="text-sm text-muted line-through">{formatINR(mrp)}</span>}
        </p>
        {p.variants.length > 0 && (
          <div className="flex items-center gap-1.5" aria-label="Available colours">
            {!plain &&
              colours.map((v) => (
                <span key={v.id} title={v.colorName} className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: v.colorHex ?? "#ccc" }} />
              ))}
            <span className="text-xs text-muted">
              {[plain ? "" : colours.length > 1 ? `${colours.length} colours` : colours[0].colorName, sized ? `${sizeCount} sizes` : ""]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
        )}
        <p className="text-xs text-muted">
          {soldOut ? (
            <span className="font-medium text-stone-700">Out of stock right now</span>
          ) : madeToOrder ? (
            <span className="font-medium text-amber-800">Not in stock · we make it in {makeTimeText(p.productionDays)}</span>
          ) : (
            <>
              In stock at {branches.join(", ")}
              {units === 1 && <span className="font-medium text-amber-700"> · Only 1 left</span>}
            </>
          )}
        </p>
        <div className="mt-auto flex gap-2 pt-2">
          {soldOut ? (
            <CustomOrderLink productId={p.id} className="flex-1 rounded-lg bg-brand px-3 py-2 text-center text-sm font-medium text-white hover:bg-brand-strong">
              <span className="flex-1 cursor-not-allowed rounded-lg bg-stone-200 px-3 py-2 text-center text-sm font-medium text-stone-600">Out of stock</span>
            </CustomOrderLink>
          ) : p.variants.length === 1 ? (
            <AddToCartButton variantId={p.variants[0].id} className="flex-1" />
          ) : (
            <Link href={url} className="flex-1 rounded-lg bg-brand px-3 py-2 text-center text-sm font-medium text-white hover:bg-brand-strong">
              Choose {sized && !plain ? "options" : sized ? "size" : "colour"}
            </Link>
          )}
          <Link href={url} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
            Details
          </Link>
        </div>
      </div>
    </article>
  );
}

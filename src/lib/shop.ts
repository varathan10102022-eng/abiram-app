import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";
import { variantLabel } from "./variants";
import { groupByRoom } from "./rooms";
import { DEFAULT_PRODUCTION_DAYS } from "./made-to-order";

/**
 * Products on the website (and the seller's store): published, with a photo and a price, and not
 * switched off ("Not available") by the master admin. All of them show in the Gallery; the shop
 * lists only the ones that can be ordered (ORDERABLE_PRODUCT).
 */
export const SHOP_PRODUCT: Prisma.ProductWhereInput = {
  status: "PUBLISHED",
  availability: { not: "NOT_AVAILABLE" },
  images: { some: {} },
  sellingPrice: { gt: 0 },
};

/** Not marked "Out of stock" by the master admin (use with ORDERABLE_VARIANT). */
export const BUYABLE_PRODUCT: Prisma.ProductWhereInput = { ...SHOP_PRODUCT, availability: "AVAILABLE" };

/**
 * Products customers can order now: a piece in stock in some showroom, or one we make ourselves
 * (made to order when out of stock). Bought-in products with no stock only show in the Gallery.
 */
export const ORDERABLE_PRODUCT: Prisma.ProductWhereInput = {
  ...BUYABLE_PRODUCT,
  OR: [{ madeByUs: true }, { stock: { some: { quantity: { gt: 0 } } } }],
};

/** For sorting: 1 when a piece can be bought now from stock (Available, with a piece in some showroom). */
export const inStockRank = (p: { availability: string; stock: { quantity: number }[] }) =>
  p.availability === "AVAILABLE" && p.stock.some((s) => s.quantity > 0) ? 1 : 0;

/** A colour / size with at least one piece in some showroom. */
export const IN_STOCK_VARIANT: Prisma.ProductVariantWhereInput = { stock: { some: { quantity: { gt: 0 } } } };

/** A colour / size that can be ordered: in stock somewhere, or made by us (made to order). */
export const ORDERABLE_VARIANT: Prisma.ProductVariantWhereInput = {
  OR: [IN_STOCK_VARIANT, { product: { madeByUs: true } }],
};

/** A shop product's colour / size that no showroom has (sellers quote these from Custom orders). */
export const OUT_OF_STOCK_VARIANT: Prisma.ProductVariantWhereInput = {
  product: SHOP_PRODUCT,
  stock: { none: { quantity: { gt: 0 } } },
};

/** The website menu: rooms → categories that have something to buy, with product counts. */
export async function getShopMenu() {
  const categories = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, slug: true, room: true, _count: { select: { products: { where: SHOP_PRODUCT } } } },
  });
  return groupByRoom(
    categories.filter((c) => c._count.products > 0).map((c) => ({ name: c.name, slug: c.slug, room: c.room, count: c._count.products })),
  );
}
export type ShopMenu = Awaited<ReturnType<typeof getShopMenu>>;

/** Showrooms as shown to customers (open ones only; the owner's settings page also gets "opening soon" ones). */
export async function getShowrooms({ withUnopened = false } = {}) {
  return db.branch.findMany({
    where: withUnopened ? {} : { opened: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, city: true, address: true, phone: true, hours: true, mapUrl: true, opened: true },
  });
}
export type Showroom = Awaited<ReturnType<typeof getShowrooms>>[number];

export type CartItemView = {
  variantId: string;
  productId: string;
  name: string;
  label: string; // colour / size, "" for single-option products
  sku: string;
  price: number;
  mrp: number;
  imageUrl: string | null;
  /** Pieces in stock across all showrooms. */
  inStock: number;
  /** Made by us and none in stock: made to order in about this many days. null = from stock. */
  makeDays: number | null;
  /** Bought-in product: can't be ordered beyond what's in stock. */
  stockOnly: boolean;
};

/** Current details for the variants in a cart. Ones that can't be ordered are simply left out. */
export async function getCartItems(variantIds: string[]): Promise<CartItemView[]> {
  const ids = [...new Set(variantIds.filter((id) => typeof id === "string"))].slice(0, 50);
  if (ids.length === 0) return [];
  const variants = await db.productVariant.findMany({
    where: { id: { in: ids }, product: BUYABLE_PRODUCT, ...ORDERABLE_VARIANT },
    include: {
      stock: { select: { quantity: true } },
      images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1 },
      product: {
        select: {
          id: true, name: true, mrp: true, sellingPrice: true, madeByUs: true, productionDays: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          _count: { select: { variants: true } },
        },
      },
    },
  });
  return variants.map((v) => {
    const inStock = v.stock.reduce((n, s) => n + Math.max(0, s.quantity), 0);
    return {
    variantId: v.id,
    productId: v.product.id,
    name: v.product.name,
    label: v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
    sku: v.sku,
    price: toNumber(v.sellingPrice ?? v.product.sellingPrice),
    mrp: toNumber(v.mrp ?? v.product.mrp),
    imageUrl: v.images[0]?.url ?? v.product.images[0]?.url ?? null,
    inStock,
    makeDays: inStock === 0 && v.product.madeByUs ? (v.product.productionDays ?? DEFAULT_PRODUCTION_DAYS) : null,
    stockOnly: !v.product.madeByUs,
    };
  });
}

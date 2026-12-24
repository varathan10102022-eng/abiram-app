import "server-only";
import type { HomeSection } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";
import { ORDERABLE_PRODUCT, inStockRank } from "./shop";
import { PRODUCT_CARD_INCLUDE, type CardProduct } from "@/components/shop/product-card";

export const HOME_SECTIONS: Record<HomeSection, { slug: string; badge: string }> = {
  TOP: { slug: "top", badge: "Top pick" },
  LOVED: { slug: "loved", badge: "❤ Loved" },
};

export function sectionFromSlug(slug: string): HomeSection | null {
  return (Object.keys(HOME_SECTIONS) as HomeSection[]).find((k) => HOME_SECTIONS[k].slug === slug) ?? null;
}

/**
 * Products for a home page row. The master admin's picks come first (in their order); with autoFill
 * the rest is filled automatically so the row is never short:
 * - Top products: most sold / quoted, then the biggest discount.
 * - Most loved: most enquiries and quotes, then newest.
 */
export async function getSectionProducts(
  section: HomeSection,
  limit: number,
  exclude: string[] = [],
  autoFill = true,
): Promise<CardProduct[]> {
  const picks = await db.homePick.findMany({
    where: { section, product: ORDERABLE_PRODUCT }, // the admin's own picks are shown even if another row has them
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    take: limit,
    include: { product: { include: PRODUCT_CARD_INCLUDE } },
  });
  const chosen = picks.map((p) => p.product);
  if (chosen.length >= limit || !autoFill) return chosen;

  const skip = new Set([...exclude, ...chosen.map((p) => p.id)]);
  const pool = await db.product.findMany({
    where: { ...ORDERABLE_PRODUCT, id: { notIn: [...skip] } },
    include: {
      ...PRODUCT_CARD_INCLUDE,
      _count: { select: { enquiries: true, quotationItems: true, webOrderItems: true, bookingItems: true } },
    },
  });
  const off = (p: (typeof pool)[number]) => {
    const mrp = toNumber(p.mrp);
    return mrp > 0 ? (mrp - toNumber(p.sellingPrice)) / mrp : 0;
  };
  const sold = (p: (typeof pool)[number]) => p._count.webOrderItems * 3 + p._count.bookingItems * 3 + p._count.quotationItems;
  const interest = (p: (typeof pool)[number]) => p._count.enquiries * 2 + p._count.quotationItems + p._count.webOrderItems;

  const ranked =
    section === "TOP"
      ? pool.sort((a, b) => inStockRank(b) - inStockRank(a) || sold(b) - sold(a) || off(b) - off(a))
      : pool.sort((a, b) => inStockRank(b) - inStockRank(a) || interest(b) - interest(a) || b.createdAt.getTime() - a.createdAt.getTime());

  // One per category first, so a row doesn't show three near-identical cots.
  const seen = new Set(chosen.map((p) => p.categoryId));
  const varied = [...ranked.filter((p) => !seen.has(p.categoryId) && seen.add(p.categoryId)), ...ranked];
  const fill = [...new Map(varied.map((p) => [p.id, p])).values()].slice(0, limit - chosen.length);
  return [...chosen, ...fill];
}

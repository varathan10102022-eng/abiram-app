import "server-only";
import type { HomeBlockKey } from "@prisma/client";
import { db } from "./db";
import type { HomeBlockSettings } from "./home-blocks-info";

export { BLOCK_INFO, ITEM_COUNTS, type HomeBlockSettings } from "./home-blocks-info";

export const BLOCK_DEFAULTS: HomeBlockSettings[] = [
  { key: "HERO", visible: true, title: "", subtitle: "", buttonText: "", itemCount: 0, autoFill: false },
  { key: "CATEGORIES", visible: true, title: "Shop by category", subtitle: "", buttonText: "", itemCount: 0, autoFill: false },
  { key: "TOP", visible: true, title: "Top products", subtitle: "Our best-selling designs", buttonText: "View more", itemCount: 3, autoFill: true },
  { key: "LOVED", visible: true, title: "Most loved", subtitle: "The designs customers ask about most", buttonText: "View more", itemCount: 3, autoFill: true },
  { key: "BROWSE", visible: true, title: "Looking for something else?", subtitle: "Browse every sofa, cot, dining set and wardrobe — by room and category.", buttonText: "Browse all furniture", itemCount: 0, autoFill: false },
  { key: "SHOWROOMS", visible: true, title: "Visit our showrooms", subtitle: "", buttonText: "Book a visit", itemCount: 0, autoFill: false },
];


/** All blocks in display order, with the master admin's changes over the defaults. */
export async function getHomeBlocks(): Promise<HomeBlockSettings[]> {
  const rows = await db.homeBlock.findMany();
  const saved = new Map(rows.map((r) => [r.key, r]));
  return BLOCK_DEFAULTS.map((d, i) => {
    const r = saved.get(d.key);
    return {
      block: {
        key: d.key,
        visible: r?.visible ?? d.visible,
        title: r?.title ?? d.title,
        subtitle: r?.subtitle ?? d.subtitle,
        buttonText: r?.buttonText ?? d.buttonText,
        itemCount: r?.itemCount ?? d.itemCount,
        autoFill: r?.autoFill ?? d.autoFill,
      },
      order: r?.sortOrder ?? i,
      i,
    };
  })
    .sort((a, b) => a.order - b.order || a.i - b.i)
    .map((x) => x.block);
}

export async function getHomeBlock(key: HomeBlockKey) {
  return (await getHomeBlocks()).find((b) => b.key === key)!;
}

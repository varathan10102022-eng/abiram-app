// Home page block descriptions shared by the admin forms (client) and the server.
import type { HomeBlockKey } from "@prisma/client";

/** What each block can be edited for — drives the admin form. */
export const BLOCK_INFO: Record<
  HomeBlockKey,
  { label: string; hint: string; title: boolean; subtitle: boolean; button: boolean; products: boolean }
> = {
  HERO: { label: "Offer banners", hint: "The sliding banners at the top. Edit the slides under “Offer banners”.", title: false, subtitle: false, button: false, products: false },
  CATEGORIES: { label: "Shop by category", hint: "Photo cards, one per category. Change photos under “Category photos & sizes”.", title: true, subtitle: true, button: false, products: false },
  TOP: { label: "Top products", hint: "A row of products you choose.", title: true, subtitle: true, button: true, products: true },
  LOVED: { label: "Most loved", hint: "A row of products you choose.", title: true, subtitle: true, button: true, products: true },
  BROWSE: { label: "Browse all banner", hint: "A banner that opens the full catalogue.", title: true, subtitle: true, button: true, products: false },
  SHOWROOMS: { label: "Visit our showrooms", hint: "Showroom cards. Edit address and hours under Showrooms.", title: true, subtitle: true, button: true, products: false },
};

export type HomeBlockSettings = {
  key: HomeBlockKey;
  visible: boolean;
  title: string;
  subtitle: string;
  buttonText: string;
  itemCount: number;
  autoFill: boolean;
};

export const ITEM_COUNTS = [3, 4, 6, 8] as const;

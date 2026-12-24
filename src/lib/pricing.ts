import "server-only";
import { db } from "./db";
import { toNumber } from "./format";

export const DEFAULT_DISCOUNT_PERCENT = 10;

/** How far below the selling price sellers may go (set by the master admin). */
export async function getDiscountPercent(): Promise<number> {
  const s = await db.shopSetting.findUnique({ where: { id: "main" }, select: { maxDiscountPercent: true } });
  return s?.maxDiscountPercent ?? DEFAULT_DISCOUNT_PERCENT;
}

/**
 * The lowest rate a seller may give: the product's own minimum when the master admin set one,
 * otherwise the selling price less the shop-wide discount limit. Never above the selling price.
 */
export function lowestRate(opts: { sellingPrice: number; minSellingPrice: number | null; percent: number }): number {
  const { sellingPrice, minSellingPrice, percent } = opts;
  const floor = minSellingPrice !== null ? minSellingPrice : Math.ceil((sellingPrice * (100 - percent)) / 100);
  return Math.min(floor, sellingPrice);
}

type Num = Parameters<typeof toNumber>[0];
type PricedVariant = {
  sellingPrice: Num | null;
  mrp: Num | null;
  minSellingPrice?: Num | null; // this colour / size's own minimum (set on the stock sheet)
  product: { sellingPrice: Num; mrp: Num; minSellingPrice: Num | null };
};

/** Selling price, MRP and the lowest allowed rate for a variant. */
export function priceLimits(v: PricedVariant, percent: number) {
  const sellingPrice = toNumber(v.sellingPrice ?? v.product.sellingPrice);
  const mrp = toNumber(v.mrp ?? v.product.mrp);
  const own = v.minSellingPrice ?? v.product.minSellingPrice;
  const min = own === null || own === undefined ? null : toNumber(own);
  return { sellingPrice, mrp, floor: lowestRate({ sellingPrice, minSellingPrice: min, percent }) };
}

/** Error text when a rate is outside what's allowed, or "" when it's fine. */
export function rateProblem(rate: number, limits: { mrp: number; floor: number }): string {
  if (!Number.isFinite(rate) || rate <= 0) return "Enter a rate.";
  if (rate < limits.floor) return `Below the lowest allowed rate (₹${limits.floor.toLocaleString("en-IN")}).`;
  if (limits.mrp > 0 && rate > limits.mrp) return `Above MRP (₹${limits.mrp.toLocaleString("en-IN")}).`;
  return "";
}

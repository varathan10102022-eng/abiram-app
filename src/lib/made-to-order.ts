// Safe to import from browser code (no server-only).
import { z } from "zod";

/** Products we make ourselves: how long making one takes. */
export const DEFAULT_PRODUCTION_DAYS = 15;
export const MAX_PRODUCTION_DAYS = 180;

/** "about 15 days" — what customers see for a made-to-order piece. */
export const makeTimeText = (days: number | null) => `about ${days ?? DEFAULT_PRODUCTION_DAYS} days`;

/**
 * The "Do we make this product?" answer on product forms. `madeByUs` must be answered (no default),
 * and when yes, the number of days to make it.
 */
export const madeByUsFields = {
  madeByUs: z.boolean({ error: "Answer: is this a product we make (production product)?" }),
  productionDays: z.number({ error: "Enter the number of days." }).int().nullable(),
};

export function checkProductionDays(
  v: { madeByUs: boolean; productionDays: number | null },
  ctx: z.RefinementCtx,
) {
  if (!v.madeByUs) return;
  const d = v.productionDays;
  if (d === null || !Number.isInteger(d) || d < 1 || d > MAX_PRODUCTION_DAYS) {
    ctx.addIssue({ code: "custom", path: ["productionDays"], message: `Enter how many days it takes to make (1–${MAX_PRODUCTION_DAYS}).` });
  }
}

/** What to save: no days for bought-in products. */
export const productionDaysToSave = (v: { madeByUs: boolean; productionDays: number | null }) => (v.madeByUs ? v.productionDays : null);

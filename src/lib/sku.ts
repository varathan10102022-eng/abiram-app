import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

type Client = Prisma.TransactionClient | typeof db;

/** SOF-0013 style: 3-letter category prefix + next number for that prefix. */
export async function nextSku(categoryName: string, client: Client = db) {
  const prefix = categoryName.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  // Compare numerically: older SKUs may use a different number of digits.
  const existing = await client.product.findMany({
    where: { sku: { startsWith: `${prefix}-` } },
    select: { sku: true },
  });
  const n = Math.max(0, ...existing.map((p) => parseInt(p.sku.slice(prefix.length + 1), 10) || 0));
  return `${prefix}-${String(n + 1).padStart(4, "0")}`;
}

/**
 * Variant part of a SKU, unique within one product:
 * "Beige" → "BEI"; "Teak" + "3½ x 6½ ft" → "TEA-3HX6H"; "Standard" + "3½ x 6½ ft" → "3HX6H".
 */
export function colourSuffix(colorName: string, used: Set<string>, sizeLabel = "") {
  const colour = colorName.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase() || "CLR";
  const size = sizeLabel
    .replace(/½/g, "H")
    .replace(/¼/g, "Q")
    .replace(/\b(ft|feet|inch|inches|in|cm|mm)\b\.?/gi, "")
    .replace(/[^0-9a-z]/gi, "")
    .toUpperCase()
    .slice(0, 10);
  // No real colour ("Standard") + a size → just the size, e.g. "3X6H".
  const base = size ? (/^standard$/i.test(colorName.trim()) ? size : `${colour}-${size}`) : colour;
  let suffix = base;
  for (let i = 2; used.has(suffix); i++) suffix = `${base}${i}`;
  used.add(suffix);
  return suffix;
}

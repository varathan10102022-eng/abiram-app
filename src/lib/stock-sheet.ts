import "server-only";
import type { Availability, Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";
import { variantLabel } from "./variants";

export type StockFilters = {
  branchId: string | null; // null = all branches
  categoryId: string | null;
  q: string;
  show: "all" | "in" | "out";
};

export type StockRow = {
  variantId: string;
  productId: string;
  sku: string; // variant SKU
  productSku: string;
  name: string;
  type: string | null; // e.g. "4-seater"
  size: string | null;
  colorName: string; // colour, plus size when the product has sizes
  colorHex: string | null;
  imageUrl: string | null;
  mrp: number;
  sellingPrice: number;
  minSellingPrice: number | null;
  qty: Record<string, number>; // by branch id
  total: number; // across the branches shown
  availability: Availability; // the whole product's setting (master admin)
};

export type StockGroup = { categoryId: string; categoryName: string; rows: StockRow[] };

export type StockSheet = {
  branches: { id: string; name: string }[]; // branches shown as columns
  allBranches: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  groups: StockGroup[];
};

/** Published products, one row per colour / size, with quantities per branch. */
export async function getStockSheet(f: StockFilters): Promise<StockSheet> {
  const [allBranches, categories] = await Promise.all([
    db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  const branches = f.branchId ? allBranches.filter((b) => b.id === f.branchId) : allBranches;

  const q = f.q.trim();
  const where: Prisma.ProductVariantWhereInput = {
    product: {
      status: "PUBLISHED",
      ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    },
    ...(q
      ? {
          OR: [
            { sku: { contains: q, mode: "insensitive" } },
            { colorName: { contains: q, mode: "insensitive" } },
            { sizeLabel: { contains: q, mode: "insensitive" } },
            { product: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const variants = await db.productVariant.findMany({
    where,
    include: {
      stock: { where: { branchId: { in: branches.map((b) => b.id) } } },
      // This colour's catalog front photo, else the product's main photo.
      images: { where: { kind: "CATALOG", angle: "FRONT" }, take: 1 },
      product: {
        include: {
          category: true,
          images: { where: { isPrimary: true }, take: 1 },
        },
      },
    },
    orderBy: [{ product: { category: { sortOrder: "asc" } } }, { product: { name: "asc" } }, { sortOrder: "asc" }],
  });

  const groups = new Map<string, StockGroup>();
  for (const v of variants) {
    const qty = Object.fromEntries(branches.map((b) => [b.id, 0]));
    for (const s of v.stock) qty[s.branchId] = s.quantity;
    const total = Object.values(qty).reduce((a, b) => a + b, 0);
    if (f.show === "in" && total === 0) continue;
    if (f.show === "out" && total > 0) continue;

    const p = v.product;
    const row: StockRow = {
      variantId: v.id,
      productId: p.id,
      sku: v.sku,
      productSku: p.sku,
      name: p.name,
      type: p.type,
      size: p.size,
      colorName: variantLabel(v),
      colorHex: v.colorHex,
      imageUrl: v.images[0]?.url ?? p.images[0]?.url ?? null,
      mrp: toNumber(v.mrp ?? p.mrp),
      sellingPrice: toNumber(v.sellingPrice ?? p.sellingPrice),
      minSellingPrice: (v.minSellingPrice ?? p.minSellingPrice) === null ? null : toNumber(v.minSellingPrice ?? p.minSellingPrice),
      qty,
      total,
      availability: p.availability,
    };
    const g = groups.get(p.categoryId) ?? { categoryId: p.categoryId, categoryName: p.category.name, rows: [] };
    g.rows.push(row);
    groups.set(p.categoryId, g);
  }

  return { branches, allBranches, categories, groups: [...groups.values()] };
}

export function parseStockFilters(
  sp: Record<string, string | string[] | undefined>,
  defaultBranchId: string | null,
): StockFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const branch = one("branch");
  const show = one("show");
  return {
    // "all" is explicit; empty means the default (seller: own branch)
    branchId: branch === "all" ? null : branch || defaultBranchId,
    categoryId: one("category") || null,
    q: one("q").slice(0, 60),
    show: show === "in" || show === "out" ? show : "all",
  };
}

export async function getRecentStockChanges(branchId: string | null, take = 15) {
  return db.stockMovement.findMany({
    where: branchId ? { branchId } : {},
    include: {
      user: { select: { name: true } },
      branch: { select: { name: true } },
      variant: { select: { sku: true, colorName: true, sizeLabel: true } },
      product: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

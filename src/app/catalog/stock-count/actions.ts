"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Failed = { ok: false; error: string };

const isTaken = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Opens a count for a showroom, or carries on with the one already open. */
export async function startCount(branchId: string): Promise<Failed> {
  const user = await requireRole("CATALOG_ADMIN");
  const branch = await db.branch.findFirst({ where: { id: String(branchId), opened: true }, select: { id: true } });
  if (!branch) return { ok: false, error: "Showroom not found. Reload the page." };
  try {
    await db.stockCount.create({ data: { branchId: branch.id, openKey: branch.id, startedById: user.id } });
  } catch (e) {
    if (!isTaken(e)) throw e; // already open (double tap, or started on another phone)
  }
  redirect(`/catalog/stock-count?branch=${branch.id}`);
}

/** Saves what was found for one colour / size, and corrects the showroom's stock when it differs. */
export async function countItem(input: { countId: string; variantId: string; expected: number; quantity: number }): Promise<{ ok: true } | Failed> {
  const user = await requireRole("CATALOG_ADMIN");
  const countId = String(input.countId);
  const variantId = String(input.variantId);
  const expected = Number(input.expected);
  const quantity = Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100_000 || !Number.isInteger(expected) || expected < 0) return { ok: false, error: "Enter a whole number, 0 or more." };

  const [count, variant] = await Promise.all([
    db.stockCount.findUnique({ where: { id: countId }, select: { id: true, branchId: true, finishedAt: true } }),
    db.productVariant.findFirst({ where: { id: variantId, product: { status: "PUBLISHED" } }, select: { id: true, productId: true } }),
  ]);
  if (!count || count.finishedAt) return { ok: false, error: "This count is finished. Go back and start a new one." };
  if (!variant) return { ok: false, error: "This product is no longer in the catalog. Reload the page." };

  const change = quantity - expected;
  const saved = await db.$transaction(async (tx) => {
    const key = { variantId_branchId: { variantId, branchId: count.branchId } };
    await tx.stock.upsert({ where: key, update: {}, create: { productId: variant.productId, variantId, branchId: count.branchId, quantity: 0 } });
    // Only if the stock is still what the phone showed: a sale or delivery meanwhile must not be lost.
    const res = await tx.stock.updateMany({ where: { variantId, branchId: count.branchId, quantity: expected }, data: { quantity } });
    if (res.count === 0) return false;
    if (change !== 0) {
      await tx.stockMovement.create({
        data: {
          productId: variant.productId, variantId, branchId: count.branchId, userId: user.id,
          quantityBefore: expected, quantityAfter: quantity, change, reason: "STOCK_COUNT", note: "Stock count",
        },
      });
    }
    await tx.stockCountItem.upsert({
      where: { countId_variantId: { countId, variantId } },
      create: { countId, variantId, quantity, adjustment: change },
      update: { quantity, adjustment: { increment: change }, countedAt: new Date() },
    });
    return true;
  });

  refresh();
  return saved ? { ok: true } : { ok: false, error: "The stock changed just now (a sale or delivery). Check the new number and save again." };
}

/** Closes the count. Items not counted keep the stock they have. */
export async function finishCount(countId: string): Promise<Failed> {
  await requireRole("CATALOG_ADMIN");
  const count = await db.stockCount.findUnique({ where: { id: String(countId) }, select: { id: true, finishedAt: true, _count: { select: { items: true } } } });
  if (!count) return { ok: false, error: "Count not found. Reload the page." };
  if (!count.finishedAt) {
    if (count._count.items === 0) return { ok: false, error: "Nothing is counted yet." };
    const notCounted = await db.productVariant.count({ where: { product: { status: "PUBLISHED" }, stockCountItems: { none: { countId: count.id } } } });
    await db.stockCount.updateMany({ where: { id: count.id, finishedAt: null }, data: { finishedAt: new Date(), openKey: null, notCounted } });
  }
  redirect(`/catalog/stock-count?report=${count.id}`);
}

/**
 * Changes a product's SKU. Its colour / size codes change with it (COT-0003-TEA → COT-0050-TEA).
 * Refused when any product or colour already uses one of the new codes. Old bills keep the old SKU.
 */
export async function changeSku(productId: string, raw: string): Promise<{ ok: true; sku: string } | Failed> {
  await requireRole("CATALOG_ADMIN");
  const sku = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "-");
  if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(sku) || sku.length < 3 || sku.length > 20) {
    return { ok: false, error: "Use 3 to 20 letters and numbers, with - between parts. For example COT-0050." };
  }
  const product = await db.product.findUnique({ where: { id: String(productId) }, select: { id: true, sku: true, status: true, variants: { select: { id: true, sku: true } } } });
  if (!product || product.status !== "PUBLISHED") return { ok: false, error: "Product not found. Reload the page." };
  if (product.sku === sku) return { ok: true, sku };

  const variants = product.variants.map((v) => ({
    id: v.id,
    old: v.sku,
    sku: v.sku.startsWith(`${product.sku}-`) ? sku + v.sku.slice(product.sku.length) : v.sku,
  }));
  // Compared without upper / lower case, so "cot-0050" and "COT-0050" can't both exist.
  const same = [sku, ...variants.map((v) => v.sku)].map((s) => ({ sku: { equals: s, mode: "insensitive" as const } }));
  const [otherProduct, otherVariant] = await Promise.all([
    db.product.findFirst({ where: { id: { not: product.id }, OR: same }, select: { sku: true, name: true } }),
    db.productVariant.findFirst({ where: { productId: { not: product.id }, OR: same }, select: { sku: true, product: { select: { name: true } } } }),
  ]);
  const clash = otherProduct ?? (otherVariant && { sku: otherVariant.sku, name: otherVariant.product.name });
  if (clash) return { ok: false, error: `${clash.sku} is already used by “${clash.name}”. Choose another SKU.` };

  try {
    await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id: product.id }, data: { sku } });
      for (const v of variants) {
        // The oldest bills have no SKU of their own and show the product's: write the old one on them first.
        await tx.quotationItem.updateMany({ where: { variantId: v.id, sku: null }, data: { sku: v.old } });
        await tx.bookingItem.updateMany({ where: { variantId: v.id, sku: null }, data: { sku: v.old } });
        if (v.sku !== v.old) await tx.productVariant.update({ where: { id: v.id }, data: { sku: v.sku } });
      }
    });
  } catch (e) {
    if (isTaken(e)) return { ok: false, error: `${sku} was just used by another product. Choose another SKU.` };
    throw e;
  }
  refresh();
  return { ok: true, sku };
}

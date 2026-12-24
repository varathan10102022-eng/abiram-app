"use server";

import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { deleteUploads } from "@/lib/storage";

type Result = { ok: true; saved: number } | { ok: false; error: string; rows?: Record<string, string> };

/** The shop-wide limit: sellers may go this many % below the selling price unless a row has its own minimum. */
export async function setDiscountPercent(value: number): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 90) return { ok: false, error: "Enter a number from 0 to 90." };
  await db.shopSetting.upsert({ where: { id: "main" }, create: { id: "main", maxDiscountPercent: n }, update: { maxDiscountPercent: n } });
  refresh();
  return { ok: true };
}

const AVAILABILITY = ["AVAILABLE", "OUT_OF_STOCK", "NOT_AVAILABLE"] as const;

/**
 * Master admin: Available / Out of stock / Not available for a whole product (all colours and sizes).
 * "Not available" hides it from the website and the seller's store — the shop's way to remove a
 * product without losing old quotations and invoices. It can be switched back any time.
 */
export async function setProductAvailability(productId: string, value: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const availability = AVAILABILITY.find((a) => a === value);
  if (!availability) return { ok: false, error: "Choose Available, Out of stock or Not available." };
  const res = await db.product.updateMany({ where: { id: String(productId) }, data: { availability } });
  if (res.count === 0) return { ok: false, error: "Product not found. Reload the page." };
  refresh();
  return { ok: true };
}

/**
 * Master admin: removes a product from the database for good — colours, stock, stock history,
 * photos and home page picks. Refused when any quotation, invoice, website order, delivery
 * challan or production order uses it, because deleting it would break those documents;
 * "Not available" is the way to remove those.
 */
export async function deleteProduct(productId: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const id = String(productId);
  const p = await db.product.findUnique({
    where: { id },
    select: {
      name: true,
      images: { select: { url: true, upload: { select: { id: true, path: true, originalPath: true } } } },
      _count: { select: { quotationItems: true, bookingItems: true, webOrderItems: true, challanItems: true, productionOrders: true } },
    },
  });
  if (!p) return { ok: false, error: "This product is already gone. Reload the page." };

  const c = p._count;
  const used = [
    [c.quotationItems, "quotation"],
    [c.bookingItems, "invoice"],
    [c.webOrderItems, "website order"],
    [c.challanItems, "delivery challan"],
    [c.productionOrders, "production order"],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, label]) => `${n} ${label}${n === 1 ? "" : "s"}`);
  if (used.length) {
    return {
      ok: false,
      error: `Can't delete "${p.name}": it is on ${used.join(" and ")}. Deleting it would break them. Set it to Not available instead — it disappears from the website and store.`,
    };
  }

  const uploads = p.images.flatMap((i) => (i.upload ? [i.upload] : []));
  await db.$transaction([
    db.enquiry.updateMany({ where: { productId: id }, data: { productId: null } }),
    db.product.delete({ where: { id } }), // colours, photos, stock, stock history and home picks go with it
    db.mediaUpload.deleteMany({ where: { id: { in: uploads.map((u) => u.id) } } }),
  ]);

  // Photo files, unless a category card or offer banner still shows the same picture.
  const urls = p.images.map((i) => i.url);
  const [cats, offers] = await Promise.all([
    db.category.findMany({ where: { imageUrl: { in: urls } }, select: { imageUrl: true } }),
    db.offer.findMany({ where: { imageUrl: { in: urls } }, select: { imageUrl: true } }),
  ]);
  const keep = new Set([...cats, ...offers].map((x) => x.imageUrl));
  const files = [
    ...p.images.filter((i) => !keep.has(i.url) && i.url.startsWith("/media/")).map((i) => i.url.slice("/media/".length)),
    ...uploads.flatMap((u) => [u.path, u.originalPath ?? ""]).filter(Boolean),
  ];
  try {
    await deleteUploads(files.filter((f) => !keep.has(`/media/${f}`)));
  } catch (e) {
    console.error("Product deleted, but some photo files could not be removed:", e);
  }

  refresh();
  return { ok: true, name: p.name };
}

/**
 * Master admin bulk edit: new selling prices for stock-sheet rows (one row = one colour / size).
 * A price can't go above the row's MRP or below its lowest price. The product's own price follows
 * its cheapest colour / size, as on the product edit page.
 */
export async function saveSellingPrices(changes: { variantId: string; price: number }[]): Promise<Result> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  if (!Array.isArray(changes) || changes.length === 0) return { ok: true, saved: 0 };
  if (changes.length > 500) return { ok: false, error: "Save fewer rows at a time." };

  const variants = await db.productVariant.findMany({
    where: { id: { in: changes.map((c) => String(c.variantId)) } },
    select: {
      id: true, productId: true, mrp: true, minSellingPrice: true,
      product: { select: { mrp: true, minSellingPrice: true } },
    },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const rows: Record<string, string> = {};
  for (const c of changes) {
    const v = byId.get(String(c.variantId));
    if (!v) return { ok: false, error: "Some rows are out of date. Reload the page." };
    const price = Number(c.price);
    const mrp = toNumber(v.mrp ?? v.product.mrp);
    const min = v.minSellingPrice ?? v.product.minSellingPrice;
    if (!Number.isFinite(price) || price <= 0) rows[v.id] = "Enter the price.";
    else if (price > mrp) rows[v.id] = `Price can't be above the MRP (₹${mrp.toLocaleString("en-IN")}).`;
    else if (min !== null && price < toNumber(min)) {
      rows[v.id] = `Price can't be below the lowest price (₹${toNumber(min).toLocaleString("en-IN")}). Change it on the product's Edit page.`;
    }
  }
  if (Object.keys(rows).length) return { ok: false, error: "Check the highlighted rows.", rows };

  await db.$transaction(async (tx) => {
    for (const c of changes) {
      const v = byId.get(String(c.variantId))!;
      // Keep the row's MRP with it, so the product's price can follow its cheapest colour / size.
      await tx.productVariant.update({
        where: { id: v.id },
        data: { sellingPrice: new Prisma.Decimal(Number(c.price)), mrp: v.mrp ?? v.product.mrp },
      });
    }
    for (const productId of new Set(changes.map((c) => byId.get(String(c.variantId))!.productId))) {
      const vs = await tx.productVariant.findMany({ where: { productId }, select: { mrp: true, sellingPrice: true } });
      const priced = vs.filter((x) => x.sellingPrice !== null && x.mrp !== null);
      if (priced.length === 0) continue;
      const cheapest = priced.reduce((a, b) => (Number(b.sellingPrice) < Number(a.sellingPrice) ? b : a));
      await tx.product.update({ where: { id: productId }, data: { sellingPrice: cheapest.sellingPrice!, mrp: cheapest.mrp! } });
    }
  });
  refresh();
  return { ok: true, saved: changes.length };
}

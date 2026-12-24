"use server";

import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { colourSuffix } from "@/lib/sku";
import { deleteUploads } from "@/lib/storage";

export type EditResult = { ok: true } | { ok: false; error: string; rows?: Record<string, string> };

export type OptionRow = { variantId: string; sizeLabel: string; mrp: number; selling: number; min: number | null };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Checks MRP ≥ selling ≥ lowest price. Returns a message, or null when fine. */
function priceProblem(mrp: number, selling: number, min: number | null) {
  if (!Number.isFinite(mrp) || mrp <= 0) return "Enter the MRP.";
  if (!Number.isFinite(selling) || selling <= 0) return "Enter the selling price.";
  if (mrp > 10_000_000 || selling > 10_000_000) return "That price looks too high.";
  if (selling > mrp) return `Selling price can't be more than the MRP (${inr(mrp)}).`;
  if (min !== null && (!Number.isFinite(min) || min <= 0)) return "Enter the lowest price, or leave it empty.";
  if (min !== null && min > selling) return `Lowest price can't be above the selling price (${inr(selling)}).`;
  return null;
}

/** The website shows the product's own MRP / selling price ("from" price for sizes): keep them at the cheapest option. */
async function syncProductPrice(tx: Prisma.TransactionClient, productId: string) {
  const vs = await tx.productVariant.findMany({ where: { productId }, select: { mrp: true, sellingPrice: true } });
  const priced = vs.filter((v) => v.sellingPrice !== null && v.mrp !== null);
  if (priced.length === 0) return;
  const cheapest = priced.reduce((a, b) => (Number(b.sellingPrice) < Number(a.sellingPrice) ? b : a));
  await tx.product.update({ where: { id: productId }, data: { sellingPrice: cheapest.sellingPrice!, mrp: cheapest.mrp! } });
}

/** Master admin: size names and prices for every colour / size of a product. */
export async function saveOptions(productId: string, rows: OptionRow[]): Promise<EditResult> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const product = await db.product.findUnique({ where: { id: String(productId) }, include: { variants: true } });
  if (!product) return { ok: false, error: "Product not found." };
  if (!Array.isArray(rows) || rows.length !== product.variants.length) {
    return { ok: false, error: "The list is out of date. Reload the page." };
  }

  const byId = new Map(product.variants.map((v) => [v.id, v]));
  const problems: Record<string, string> = {};
  const seen = new Set<string>();
  for (const r of rows) {
    const v = byId.get(String(r.variantId));
    if (!v) return { ok: false, error: "The list is out of date. Reload the page." };
    const size = String(r.sizeLabel ?? "").trim();
    if (size.length > 40) problems[v.id] = "Keep the size under 40 characters.";
    const key = `${v.colorName.toLowerCase()}|${size.toLowerCase()}`;
    if (seen.has(key)) problems[v.id] = "Two rows have the same colour and size.";
    seen.add(key);
    const p = priceProblem(Number(r.mrp), Number(r.selling), r.min === null ? null : Number(r.min));
    if (p) problems[v.id] = p;
  }
  if (Object.keys(problems).length) return { ok: false, error: "Check the highlighted rows.", rows: problems };

  await db.$transaction(async (tx) => {
    for (const r of rows) {
      await tx.productVariant.update({
        where: { id: String(r.variantId) },
        data: {
          sizeLabel: String(r.sizeLabel ?? "").trim(),
          mrp: new Prisma.Decimal(Number(r.mrp)),
          sellingPrice: new Prisma.Decimal(Number(r.selling)),
          minSellingPrice: r.min === null ? null : new Prisma.Decimal(Number(r.min)),
        },
      });
    }
    await syncProductPrice(tx, product.id);
  });
  refresh();
  return { ok: true };
}

/** Master admin: adds a colour and/or size. Its photos are added in the Photos section below. */
export async function addOption(
  productId: string,
  input: { colorName: string; colorHex: string; sizeLabel: string; mrp: number; selling: number },
): Promise<EditResult> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const product = await db.product.findUnique({ where: { id: String(productId) }, include: { variants: true } });
  if (!product) return { ok: false, error: "Product not found." };
  const colorName = String(input.colorName ?? "").trim() || "Standard";
  const sizeLabel = String(input.sizeLabel ?? "").trim();
  const colorHex = /^#[0-9a-fA-F]{6}$/.test(String(input.colorHex)) ? input.colorHex : null;
  if (colorName.length > 40 || sizeLabel.length > 40) return { ok: false, error: "Keep colour and size under 40 characters." };
  if (product.variants.length >= 40) return { ok: false, error: "This product already has 40 options." };
  const clash = product.variants.some(
    (v) => v.colorName.toLowerCase() === colorName.toLowerCase() && v.sizeLabel.toLowerCase() === sizeLabel.toLowerCase(),
  );
  if (clash) return { ok: false, error: "That colour and size is already there." };
  const p = priceProblem(Number(input.mrp), Number(input.selling), null);
  if (p) return { ok: false, error: p };

  const used = new Set(product.variants.map((v) => v.sku.slice(product.sku.length + 1)));
  await db.$transaction(async (tx) => {
    await tx.productVariant.create({
      data: {
        productId: product.id,
        sku: `${product.sku}-${colourSuffix(colorName, used, sizeLabel)}`,
        colorName,
        colorHex,
        sizeLabel,
        mrp: new Prisma.Decimal(Number(input.mrp)),
        sellingPrice: new Prisma.Decimal(Number(input.selling)),
        sortOrder: Math.max(0, ...product.variants.map((v) => v.sortOrder)) + 1,
      },
    });
    await syncProductPrice(tx, product.id);
  });
  refresh();
  return { ok: true };
}

/** Master admin: removes one colour / size — not the last one, and not one on any bill or order. */
export async function removeOption(productId: string, variantId: string): Promise<EditResult> {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const v = await db.productVariant.findFirst({
    where: { id: String(variantId), productId: String(productId) },
    include: {
      images: { select: { url: true, upload: { select: { id: true, path: true, originalPath: true } } } },
      _count: { select: { quotationItems: true, bookingItems: true, webOrderItems: true, challanItems: true, productionOrders: true } },
      product: { select: { _count: { select: { variants: true } } } },
    },
  });
  if (!v) return { ok: false, error: "Already removed. Reload the page." };
  if (v.product._count.variants <= 1) {
    return { ok: false, error: "A product needs at least one colour / size. Delete the whole product from the stock sheet instead." };
  }
  const c = v._count;
  if (c.quotationItems + c.bookingItems + c.webOrderItems + c.challanItems + c.productionOrders > 0) {
    return { ok: false, error: "This colour / size is on a quotation, invoice, order or challan, so it can't be removed." };
  }

  const uploads = v.images.flatMap((i) => (i.upload ? [i.upload] : []));
  await db.$transaction(async (tx) => {
    await tx.productVariant.delete({ where: { id: v.id } }); // its photos, stock and stock history go with it
    await tx.mediaUpload.deleteMany({ where: { id: { in: uploads.map((u) => u.id) } } });
    await syncProductPrice(tx, String(productId));
  });

  // Delete photo files that nothing else shows any more.
  const urls = v.images.map((i) => i.url);
  const [imgs, cats, offers] = await Promise.all([
    db.productImage.findMany({ where: { url: { in: urls } }, select: { url: true } }),
    db.category.findMany({ where: { imageUrl: { in: urls } }, select: { imageUrl: true } }),
    db.offer.findMany({ where: { imageUrl: { in: urls } }, select: { imageUrl: true } }),
  ]);
  const keep = new Set<string | null>([...imgs.map((x) => x.url), ...cats.map((x) => x.imageUrl), ...offers.map((x) => x.imageUrl)]);
  const files = [
    ...urls.filter((u) => !keep.has(u) && u.startsWith("/media/")).map((u) => u.slice("/media/".length)),
    ...uploads.flatMap((u) => [u.path, u.originalPath ?? ""]).filter((f) => f && !keep.has(`/media/${f}`)),
  ];
  try {
    await deleteUploads(files);
  } catch (e) {
    console.error("Option removed, but some photo files could not be deleted:", e);
  }
  refresh();
  return { ok: true };
}

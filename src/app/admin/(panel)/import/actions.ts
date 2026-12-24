"use server";

import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { slug } from "@/lib/photo-names";
import { buildImportPlan, fileKey, matchPhotoNames, parseCsv, type ImportProduct } from "@/lib/product-import";
import { colourSuffix, nextSku } from "@/lib/sku";
import { getImportContext } from "./context";

export type ImportPhoto = { name: string; uploadId?: string; error?: string };

export type ImportResult =
  | {
      ok: true;
      created: { sku: string; name: string }[];
      skipped: { sku: string; name: string }[];
      failed: { name: string; errors: string[] }[];
    }
  | { ok: false; error: string };

const MAX_ROWS = 2000;

export async function importProducts(csvText: string, photos: ImportPhoto[]): Promise<ImportResult> {
  const user = await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  if (typeof csvText !== "string" || csvText.length > 2_000_000) return { ok: false, error: "The sheet file is too large." };
  if (!Array.isArray(photos)) return { ok: false, error: "Photo list was not received." };

  const table = parseCsv(csvText);
  if (table.length > MAX_ROWS + 1) return { ok: false, error: `Import at most ${MAX_ROWS} rows at a time.` };

  const ctx = await getImportContext();
  const nameMap = matchPhotoNames(photos.map((p) => String(p.name ?? "")));
  const photoByKey = new Map(photos.map((p) => [fileKey(String(p.name ?? "")), p]));
  const plan = buildImportPlan(table, ctx, new Set(nameMap.keys()));
  if (plan.fileErrors.length) return { ok: false, error: plan.fileErrors.join(" ") };

  // Every photo must be this admin's own fresh upload.
  const uploadIds = photos.flatMap((p) => (typeof p.uploadId === "string" ? [p.uploadId] : []));
  const uploads = await db.mediaUpload.findMany({
    where: { id: { in: uploadIds }, userId: user.id, productImage: null },
    select: { id: true, path: true },
  });
  const uploadPath = new Map(uploads.map((u) => [u.id, u.path]));
  const usedUploads = new Set<string>();
  const categoryIds = new Map<string, string>(); // new category name (lower) → id

  const result = { ok: true as const, created: [] as { sku: string; name: string }[], skipped: [] as { sku: string; name: string }[], failed: [] as { name: string; errors: string[] }[] };

  for (const p of plan.products) {
    if (p.existingSku) {
      result.skipped.push({ sku: p.existingSku, name: p.name });
      continue;
    }
    if (p.errors.length) {
      result.failed.push({ name: p.name || `Row ${p.rows[0]}`, errors: p.errors });
      continue;
    }

    // Resolve the sheet's photo names to uploaded files.
    const photoErrors: string[] = [];
    const resolved = new Map<string, { uploadId: string; path: string }>(); // sheet name key → upload
    for (const img of p.images) {
      const photo = photoByKey.get(nameMap.get(fileKey(img)) ?? "");
      const path = photo?.uploadId ? uploadPath.get(photo.uploadId) : undefined;
      if (!photo || !photo.uploadId || !path) photoErrors.push(`Photo "${img}": ${(photo?.error ?? "upload failed").replace(/\.+$/, "")}.`);
      else if (usedUploads.has(photo.uploadId)) photoErrors.push(`Photo "${img}" is already used by another product.`);
      else resolved.set(fileKey(img), { uploadId: photo.uploadId, path });
    }
    if (photoErrors.length) {
      result.failed.push({ name: p.name, errors: photoErrors });
      continue;
    }

    try {
      const categoryId = p.categoryId ?? (await ensureCategory(p.categoryName, categoryIds));
      const sku = await createImportedProduct(p, categoryId, user.id, resolved, ctx.branches.map((b) => b.id));
      for (const r of resolved.values()) usedUploads.add(r.uploadId);
      result.created.push({ sku, name: p.name });
    } catch (e) {
      console.error("Import failed for", p.name, e);
      result.failed.push({ name: p.name, errors: ["Could not save this product. Try importing it again."] });
    }
  }

  return result;
}

async function ensureCategory(name: string, cache: Map<string, string>) {
  const key = name.toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  const found = await db.category.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true } });
  if (found) {
    cache.set(key, found.id);
    return found.id;
  }
  const max = await db.category.aggregate({ _max: { sortOrder: true } });
  for (let n = 1; ; n++) {
    try {
      const created = await db.category.create({
        data: { name, slug: n === 1 ? slug(name) : `${slug(name)}-${n}`, sortOrder: (max._max.sortOrder ?? 0) + 1 },
      });
      cache.set(key, created.id);
      return created.id;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && n < 20) continue;
      throw e;
    }
  }
}

async function createImportedProduct(
  p: ImportProduct,
  categoryId: string,
  adminId: string,
  photos: Map<string, { uploadId: string; path: string }>,
  branchIds: string[],
) {
  const category = await db.category.findUniqueOrThrow({ where: { id: categoryId }, select: { name: true } });

  for (let attempt = 0; ; attempt++) {
    const sku = await nextSku(category.name);
    try {
      await db.$transaction(async (tx) => {
        const now = new Date();
        const product = await tx.product.create({
          data: {
            sku,
            name: p.name,
            categoryId,
            type: p.type,
            size: p.size,
            material: p.material,
            description: p.description,
            madeByUs: p.madeByUs,
            productionDays: p.productionDays,
            mrp: new Prisma.Decimal(p.mrp),
            sellingPrice: new Prisma.Decimal(p.sellingPrice),
            status: "PUBLISHED",
            submittedById: adminId,
            reviewedById: adminId,
            publishedAt: now,
          },
        });

        const used = new Set<string>();
        const placed = new Set<string>(); // each photo goes on the first variant that names it
        for (const [i, v] of p.variants.entries()) {
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: `${sku}-${colourSuffix(v.colorName, used, v.sizeLabel)}`,
              colorName: v.colorName,
              sizeLabel: v.sizeLabel,
              ...(p.pricedBySize
                ? { mrp: new Prisma.Decimal(v.mrp), sellingPrice: new Prisma.Decimal(v.sellingPrice) }
                : {}),
              sortOrder: i,
            },
          });

          for (const name of v.images) {
            const photo = photos.get(fileKey(name));
            if (!photo || placed.has(photo.uploadId)) continue;
            await tx.productImage.create({
              data: {
                productId: product.id,
                variantId: variant.id,
                uploadId: photo.uploadId,
                url: `/media/${photo.path}`,
                angle: placed.size === 0 ? "FRONT" : "OTHER",
                kind: "CATALOG",
                isPrimary: placed.size === 0, // the first photo is the main one
                sortOrder: placed.size,
              },
            });
            placed.add(photo.uploadId);
          }

          // A stock row for every branch, so the product shows on every stock list.
          await tx.stock.createMany({
            data: branchIds.map((branchId) => ({ productId: product.id, variantId: variant.id, branchId, quantity: v.qty[branchId] ?? 0 })),
          });
          const moves = branchIds.filter((b) => (v.qty[b] ?? 0) > 0);
          if (moves.length) {
            await tx.stockMovement.createMany({
              data: moves.map((branchId) => ({
                productId: product.id,
                variantId: variant.id,
                branchId,
                userId: adminId,
                quantityBefore: 0,
                quantityAfter: v.qty[branchId],
                change: v.qty[branchId],
                reason: "STOCK_COUNT" as const,
                note: "Bulk import",
              })),
            });
          }
        }
      });
      return sku;
    } catch (e) {
      // Someone else took this SKU at the same moment — try the next number.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
}

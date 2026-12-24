import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { CATALOG_REQUIRED_ANGLES } from "./product-input";
import { ORIGINALS_DIR, deleteUploads, listUploads, uploadSizes } from "./storage";

/**
 * Sellers' photos are stored twice: the full-size original (originals/…, for the catalog admin to
 * edit) and a smaller website copy (products/…). Once a product is published with its catalog
 * photos, the full-size originals are no longer needed: they are deleted when the catalog admin
 * publishes (clearProductOriginals), and the master admin's Photo storage page clears any left over.
 * Website copies are never deleted here.
 */
export type OldPhotos = { productId: string; name: string; sku: string; paths: string[]; bytes: number };
export type Amount = { files: number; bytes: number };

const DELETE_BATCH = 100;
const amount = (): Amount => ({ files: 0, bytes: 0 });
function add(a: Amount, bytes: number) {
  a.files += 1;
  a.bytes += bytes;
}

const PHOTO_FIELDS = {
  status: true,
  variants: {
    select: { images: { select: { kind: true, angle: true, url: true, upload: { select: { originalPath: true } } } } },
  },
} satisfies Prisma.ProductSelect;
type ProductPhotos = Prisma.ProductGetPayload<{ select: typeof PHOTO_FIELDS }>;

const filePath = (url: string) => url.replace(/^\/media\//, "");

/** One product's seller originals that are in storage: which can be deleted, and why others are kept. */
function sortOriginals(p: ProductPhotos, stored: Map<string, number>) {
  const catalog = p.variants.map((v) => v.images.filter((i) => i.kind === "CATALOG"));
  // Every colour has its required catalog photos, and those files really are in storage.
  const complete =
    catalog.length > 0 &&
    catalog.every(
      (photos) =>
        CATALOG_REQUIRED_ANGLES.every((a) => photos.some((i) => i.angle === a.angle)) && photos.every((i) => stored.has(filePath(i.url))),
    );
  const catalogUrls = new Set(catalog.flat().map((i) => i.url));
  return p.variants
    .flatMap((v) => v.images)
    .flatMap((img) => {
      const file = img.upload?.originalPath;
      const bytes = file ? stored.get(file) : undefined;
      if (img.kind !== "ORIGINAL" || !file?.startsWith(`${ORIGINALS_DIR}/`) || bytes === undefined) return [];
      const result =
        p.status !== "PUBLISHED" ? ("notPublished" as const)
        : !complete ? ("incomplete" as const)
        // Used as the catalog photo without editing: this is the only full-size copy of it.
        : catalogUrls.has(img.url) ? ("usedAsCatalog" as const)
        : ("clear" as const);
      return [{ file, bytes, result }];
    });
}

/** Storage used by photos, and which seller originals can be deleted. Reads only. */
export async function getPhotoStorage() {
  const [stored, products] = await Promise.all([
    listUploads(),
    db.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true, ...PHOTO_FIELDS },
    }),
  ]);

  const total = amount();
  const originals = amount();
  for (const [file, bytes] of stored) {
    add(total, bytes);
    if (file.startsWith(`${ORIGINALS_DIR}/`)) add(originals, bytes);
  }

  const clearable: OldPhotos[] = [];
  const kept = { notPublished: amount(), incomplete: amount(), usedAsCatalog: amount() };
  for (const p of products) {
    const old: OldPhotos = { productId: p.id, name: p.name, sku: p.sku, paths: [], bytes: 0 };
    for (const { file, bytes, result } of sortOriginals(p, stored)) {
      if (result === "clear") {
        old.paths.push(file);
        old.bytes += bytes;
      } else add(kept[result], bytes);
    }
    if (old.paths.length) clearable.push(old);
  }

  const clearTotal: Amount = {
    files: clearable.reduce((n, p) => n + p.paths.length, 0),
    bytes: clearable.reduce((n, p) => n + p.bytes, 0),
  };
  return { total, originals, clearable, clearTotal, kept };
}

/** Permanently deletes these originals. Downloads on the review page then use the website copy. */
export async function deleteOriginals(paths: string[]) {
  for (let i = 0; i < paths.length; i += DELETE_BATCH) {
    const batch = paths.slice(i, i + DELETE_BATCH);
    await deleteUploads(batch);
    await db.mediaUpload.updateMany({
      where: { originalPath: { in: batch } },
      data: { originalPath: null, originalMimeType: null, originalSizeBytes: null, originalWidth: null, originalHeight: null },
    });
  }
}

/**
 * Deletes one product's seller originals if it is finished (same rules as above); otherwise does
 * nothing. Never throws: anything left over still shows on the Photo storage page.
 */
export async function clearProductOriginals(productId: string) {
  try {
    const product = await db.product.findUnique({ where: { id: productId }, select: PHOTO_FIELDS });
    if (product?.status !== "PUBLISHED") return;
    const images = product.variants.flatMap((v) => v.images);
    const originals = images.flatMap((i) => (i.kind === "ORIGINAL" && i.upload?.originalPath ? [i.upload.originalPath] : []));
    if (originals.length === 0) return;
    const stored = await uploadSizes([...originals, ...images.filter((i) => i.kind === "CATALOG").map((i) => filePath(i.url))]);
    await deleteOriginals(sortOriginals(product, stored).flatMap((o) => (o.result === "clear" ? [o.file] : [])));
  } catch (e) {
    console.error(`Seller originals of product ${productId} could not be deleted`, e);
  }
}

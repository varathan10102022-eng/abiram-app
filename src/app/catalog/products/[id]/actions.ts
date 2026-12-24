"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { checkProductionDays, madeByUsFields, productionDaysToSave } from "@/lib/made-to-order";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clearProductOriginals } from "@/lib/photo-cleanup";
import { ANGLES, CATALOG_REQUIRED_ANGLES, MAX_CATALOG_PHOTOS, SINGLE_ANGLES, fieldErrors } from "@/lib/product-input";

export type ActionResult = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

const REQUIRED = new Set<string>(CATALOG_REQUIRED_ANGLES.map((a) => a.angle));
const angleEnum = z.enum(ANGLES);
type Angle = z.infer<typeof angleEnum>;

/** Loads the product and checks the catalog admin may still change it. */
async function editableProduct(productId: string) {
  const product = await db.product.findUnique({ where: { id: productId }, include: { variants: true } });
  if (!product) return { ok: false as const, error: "Product not found." };
  if (product.status !== "PENDING_REVIEW" && product.status !== "PUBLISHED") {
    return { ok: false as const, error: "This product is with the seller for corrections and can't be edited now." };
  }
  return { ok: true as const, product };
}

// ─────────────────────────── Catalog details ───────────────────────────

const optionalText = (max: number) =>
  z.string().trim().max(max, { error: `Keep this under ${max} characters.` }).transform((v) => v || null);

const detailsInput = z.object({
  name: z.string().trim().min(3, { error: "Enter the product name." }).max(120),
  categoryId: z.string().min(1, { error: "Choose a category." }),
  type: optionalText(60),
  size: optionalText(60),
  material: optionalText(80),
  description: optionalText(1000),
  ...madeByUsFields,
  variants: z.array(
    z.object({
      id: z.string(),
      colorName: z.string().trim().min(1, { error: "Enter the colour name." }).max(40),
      colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
  ),
}).superRefine(checkProductionDays);

export async function saveCatalogDetails(productId: string, raw: unknown): Promise<ActionResult> {
  await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const found = await editableProduct(productId);
  if (!found.ok) return { ok: false, error: found.error };

  const parsed = detailsInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  const d = parsed.data;

  const ownVariantIds = new Set(found.product.variants.map((v) => v.id));
  if (d.variants.some((v) => !ownVariantIds.has(v.id))) return { ok: false, error: "Colour list is out of date. Reload the page." };
  // Colour + size must stay unique (sized products repeat the colour once per size).
  const sizeOf = new Map(found.product.variants.map((v) => [v.id, v.sizeLabel]));
  const names = d.variants.map((v) => `${v.colorName.toLowerCase()}|${sizeOf.get(v.id) ?? ""}`);
  if (new Set(names).size !== names.length) return { ok: false, error: "Two colours have the same name." };
  if (!(await db.category.findUnique({ where: { id: d.categoryId } }))) {
    return { ok: false, error: "Choose a category.", fields: { categoryId: "Choose a category." } };
  }

  await db.$transaction([
    db.product.update({
      where: { id: productId },
      data: {
        name: d.name, categoryId: d.categoryId, type: d.type, size: d.size, material: d.material, description: d.description,
        madeByUs: d.madeByUs, productionDays: productionDaysToSave(d),
      },
    }),
    ...d.variants.map((v) =>
      db.productVariant.update({ where: { id: v.id }, data: { colorName: v.colorName, colorHex: v.colorHex } }),
    ),
  ]);
  // A live product is finished, so the seller's full-size photos are no longer needed.
  if (found.product.status === "PUBLISHED") after(() => clearProductOriginals(productId));
  refresh();
  return { ok: true };
}

// ─────────────────────────── Catalog photos ───────────────────────────

async function checkVariant(productId: string, variantId: string) {
  const found = await editableProduct(productId);
  if (!found.ok) return found;
  if (!found.product.variants.some((v) => v.id === variantId)) return { ok: false as const, error: "Colour not found." };
  return found;
}

/**
 * Adds the edited (catalog) photo for one angle of one colour. Angles that hold one photo (front,
 * room, right, left…) replace the old one; a colour holds at most MAX_CATALOG_PHOTOS in all.
 */
async function putCatalogImage(productId: string, variantId: string, angle: Angle, url: string, uploadId: string | null): Promise<ActionResult> {
  return db.$transaction(async (tx) => {
    if (SINGLE_ANGLES.has(angle)) {
      await tx.productImage.deleteMany({ where: { variantId, angle, kind: "CATALOG" } });
    }
    const count = await tx.productImage.count({ where: { variantId, kind: "CATALOG" } });
    if (count >= MAX_CATALOG_PHOTOS) {
      return { ok: false as const, error: `Up to ${MAX_CATALOG_PHOTOS} catalog photos per colour. Remove one first.` };
    }
    await tx.productImage.create({
      data: { productId, variantId, angle, url, uploadId, kind: "CATALOG", sortOrder: count },
    });
    return { ok: true as const };
  });
}

export async function uploadCatalogImage(
  productId: string,
  variantId: string,
  angle: Angle,
  uploadId: string,
): Promise<ActionResult> {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  if (!angleEnum.safeParse(angle).success) return { ok: false, error: "Unknown photo angle." };
  const found = await checkVariant(productId, variantId);
  if (!found.ok) return { ok: false, error: found.error };

  const upload = await db.mediaUpload.findFirst({ where: { id: uploadId, userId: user.id, productImage: null } });
  if (!upload) return { ok: false, error: "Photo upload not found. Please upload it again." };

  const res = await putCatalogImage(productId, variantId, angle, `/media/${upload.path}`, upload.id);
  if (res.ok) refresh();
  return res;
}

/** Uses one of the seller's photos as a catalog photo as it is (when it needs no editing). */
export async function copySellerPhoto(productId: string, variantId: string, imageId: string, asAngle?: Angle): Promise<ActionResult> {
  await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const found = await checkVariant(productId, variantId);
  if (!found.ok) return { ok: false, error: found.error };
  if (asAngle && !angleEnum.safeParse(asAngle).success) return { ok: false, error: "Unknown photo angle." };

  const original = await db.productImage.findFirst({ where: { id: imageId, variantId, kind: "ORIGINAL" } });
  if (!original) return { ok: false, error: "Seller photo not found." };

  const res = await putCatalogImage(productId, variantId, asAngle ?? original.angle, original.url, null);
  if (res.ok) refresh();
  return res;
}

export async function removeCatalogImage(productId: string, imageId: string): Promise<ActionResult> {
  await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const found = await editableProduct(productId);
  if (!found.ok) return { ok: false, error: found.error };

  const image = await db.productImage.findFirst({ where: { id: imageId, productId, kind: "CATALOG" } });
  if (!image) return { ok: false, error: "Photo not found." };
  if (found.product.status === "PUBLISHED" && REQUIRED.has(image.angle)) {
    return { ok: false, error: "This product is live. Replace the photo instead of removing it." };
  }

  await db.productImage.delete({ where: { id: imageId } });
  refresh();
  return { ok: true };
}

// ─────────────────────────── Decision ───────────────────────────

export async function publishProduct(productId: string): Promise<ActionResult> {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const product = await db.product.findUnique({
    where: { id: productId },
    include: { variants: { orderBy: { sortOrder: "asc" }, include: { images: { where: { kind: "CATALOG" } } } } },
  });
  if (!product) return { ok: false, error: "Product not found." };
  if (product.status !== "PENDING_REVIEW") return { ok: false, error: "Only products waiting for review can be published." };

  const missing = product.variants.flatMap((v) => {
    const have = new Set(v.images.map((i) => i.angle));
    const gaps: string[] = CATALOG_REQUIRED_ANGLES.filter((a) => !have.has(a.angle)).map((a) => a.label);
    if (v.images.length > MAX_CATALOG_PHOTOS) gaps.push(`only ${MAX_CATALOG_PHOTOS} photos allowed`);
    return gaps.length ? [`${v.colorName}: ${gaps.join(", ")}`] : [];
  });
  if (missing.length) {
    return { ok: false, error: `Add catalog photos before publishing — ${missing.join("; ")}.` };
  }

  const primary = product.variants[0].images.find((i) => i.angle === "FRONT")!;
  // Every branch's stock list should show the product, at 0 where that branch has none.
  const branches = await db.branch.findMany({ select: { id: true } });
  await db.$transaction([
    db.stock.createMany({
      data: product.variants.flatMap((v) => branches.map((b) => ({ productId, variantId: v.id, branchId: b.id, quantity: 0 }))),
      skipDuplicates: true,
    }),
    db.productImage.updateMany({ where: { productId }, data: { isPrimary: false } }),
    db.productImage.update({ where: { id: primary.id }, data: { isPrimary: true } }),
    db.product.update({
      where: { id: productId },
      data: { status: "PUBLISHED", publishedAt: new Date(), reviewedById: user.id, reviewNote: null },
    }),
    ...(product.submittedById && product.submittedById !== user.id
      ? [
          db.notification.create({
            data: {
              userId: product.submittedById,
              title: `Published: ${product.name}`,
              body: `${product.sku} is now on the website and stock list.`,
              link: `/products/${productId}`,
            },
          }),
        ]
      : []),
  ]);
  // Finished: the seller's full-size photos are no longer needed.
  after(() => clearProductOriginals(productId));
  redirect(`/catalog?done=published&sku=${encodeURIComponent(product.sku)}`);
}

export async function returnForCorrections(productId: string, note: string): Promise<ActionResult> {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const reason = String(note ?? "").trim();
  if (reason.length < 5) return { ok: false, error: "Tell the seller what to correct (at least 5 characters)." };
  if (reason.length > 1000) return { ok: false, error: "Keep the note under 1000 characters." };

  const product = await db.product.findUnique({ where: { id: productId } });
  if (!product) return { ok: false, error: "Product not found." };
  if (product.status !== "PENDING_REVIEW") return { ok: false, error: "Only products waiting for review can be returned." };

  await db.$transaction([
    db.product.update({
      where: { id: productId },
      data: { status: "RETURNED", reviewNote: reason, reviewedById: user.id },
    }),
    ...(product.submittedById && product.submittedById !== user.id
      ? [
          db.notification.create({
            data: {
              userId: product.submittedById,
              title: `Corrections needed: ${product.name}`,
              body: reason,
              link: "/seller/products",
            },
          }),
        ]
      : []),
  ]);
  redirect(`/catalog?done=returned&sku=${encodeURIComponent(product.sku)}`);
}

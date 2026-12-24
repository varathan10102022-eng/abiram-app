"use server";

import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { productionDaysToSave } from "@/lib/made-to-order";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { fieldErrors, productInput, type ProductInput } from "@/lib/product-input";
import { colourSuffix, nextSku } from "@/lib/sku";

export type SubmitProductState = { errors?: Record<string, string> };

export async function submitProduct(_prev: SubmitProductState, formData: FormData): Promise<SubmitProductState> {
  // Sellers (for their own showroom), the catalog admin and the owner add products.
  const user = await requireRole("SELLER", "CATALOG_ADMIN", "MASTER_ADMIN");
  if (!user.branchId) return { errors: { _form: "Your account has no showroom set. Ask the master admin to set one on the Staff page." } };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { errors: { _form: "Form data was not received. Please try again." } };
  }

  const parsed = productInput.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const input = parsed.data;

  // Every photo must be this seller's own upload and not already used by another product.
  const uploadIds = input.variants.flatMap((v) => v.images.map((i) => i.uploadId));
  if (new Set(uploadIds).size !== uploadIds.length) {
    return { errors: { _form: "The same photo is used twice. Please upload each photo once." } };
  }
  const uploads = await db.mediaUpload.findMany({
    where: { id: { in: uploadIds }, userId: user.id, productImage: null },
    select: { id: true, path: true },
  });
  if (uploads.length !== uploadIds.length) {
    return { errors: { _form: "Some photos are missing or expired. Please upload them again." } };
  }
  const uploadPath = new Map(uploads.map((u) => [u.id, u.path]));

  const category = await db.category.findUnique({ where: { id: input.categoryId } });
  if (!category) return { errors: { categoryId: "Choose a category." } };

  let sku = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    sku = await nextSku(category.name);
    try {
      await createProduct(input, sku, user.id, user.branchId, uploadPath);
      break;
    } catch (e) {
      // Another seller took the same SKU at the same moment — try the next number.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Saving product failed", e);
      return { errors: { _form: "Could not save the product. Please try again." } };
    }
  }

  redirect(
    user.role === "SELLER"
      ? `/seller/products?created=${encodeURIComponent(sku)}`
      : `/catalog?done=added&sku=${encodeURIComponent(sku)}`,
  );
}

async function createProduct(
  input: ProductInput,
  sku: string,
  sellerId: string,
  branchId: string,
  uploadPath: Map<string, string>,
) {
  await db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        sku,
        name: input.name,
        categoryId: input.categoryId,
        type: input.type,
        size: input.size,
        material: input.material,
        description: input.description,
        madeByUs: input.madeByUs,
        productionDays: productionDaysToSave(input),
        mrp: new Prisma.Decimal(input.mrp),
        sellingPrice: new Prisma.Decimal(input.sellingPrice),
        status: "PENDING_REVIEW",
        submittedById: sellerId,
      },
    });

    const usedSuffixes = new Set<string>();
    for (const [vIndex, v] of input.variants.entries()) {
      const variant = await tx.productVariant.create({
        data: {
          productId: product.id,
          sku: `${sku}-${colourSuffix(v.colorName, usedSuffixes)}`,
          colorName: v.colorName,
          colorHex: v.colorHex,
          sortOrder: vIndex,
        },
      });

      await tx.productImage.createMany({
        data: v.images.map((img, i) => ({
          productId: product.id,
          variantId: variant.id,
          uploadId: img.uploadId,
          url: `/media/${uploadPath.get(img.uploadId)}`,
          angle: img.angle,
          kind: "ORIGINAL" as const,
          isPrimary: vIndex === 0 && img.angle === "FRONT",
          sortOrder: i,
        })),
      });

      await tx.stock.create({
        data: { productId: product.id, variantId: variant.id, branchId, quantity: v.quantity },
      });
    }

    const catalogAdmins = await tx.user.findMany({
      where: { role: { in: ["CATALOG_ADMIN", "ACCOUNTANT"] }, status: "ACTIVE", id: { not: sellerId } },
      select: { id: true },
    });
    if (catalogAdmins.length) {
      await tx.notification.createMany({
        data: catalogAdmins.map((a) => ({
          userId: a.id,
          title: `New product to review: ${input.name}`,
          body: `${sku} · ${input.variants.length} colour${input.variants.length > 1 ? "s" : ""}`,
          link: "/catalog",
        })),
      });
    }
  });
}

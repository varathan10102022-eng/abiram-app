import "server-only";
import { db } from "@/lib/db";
import type { ReviewProduct } from "./review-editor";

/** The product with its colours, stock and photos, shaped for the editor (catalog review and master admin edit). */
export async function loadReviewProduct(id: string) {
  const [product, categories] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: {
        category: true,
        submittedBy: { include: { branch: true } },
        reviewedBy: true,
        variants: {
          orderBy: { sortOrder: "asc" },
          include: {
            images: {
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
              include: { upload: { select: { originalWidth: true, originalHeight: true, originalSizeBytes: true } } },
            },
            stock: { include: { branch: true } },
          },
        },
      },
    }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) return null;

  // Plain, serialisable data for the client editor.
  const data: ReviewProduct = {
    id: product.id,
    sku: product.sku,
    status: product.status,
    name: product.name,
    categoryId: product.categoryId,
    type: product.type ?? "",
    size: product.size ?? "",
    material: product.material ?? "",
    description: product.description ?? "",
    madeByUs: product.madeByUs,
    productionDays: product.productionDays,
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      colorName: v.colorName,
      sizeLabel: v.sizeLabel,
      colorHex: v.colorHex ?? "#cccccc",
      stock: v.stock.map((s) => ({ branch: s.branch.name, quantity: s.quantity })),
      images: v.images.map((i) => ({
        id: i.id,
        url: i.url,
        angle: i.angle,
        kind: i.kind,
        original:
          i.upload?.originalWidth && i.upload.originalHeight
            ? { width: i.upload.originalWidth, height: i.upload.originalHeight, sizeBytes: i.upload.originalSizeBytes ?? 0 }
            : null,
      })),
    })),
  };

  return { product, data, categories };
}

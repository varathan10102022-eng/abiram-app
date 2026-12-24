import "server-only";
import { db } from "@/lib/db";
import type { ImportContext } from "@/lib/product-import";

export async function getImportContext(): Promise<ImportContext> {
  const [branches, categories, existing] = await Promise.all([
    db.branch.findMany({ where: { opened: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.product.findMany({ where: { status: { not: "ARCHIVED" } }, select: { sku: true, name: true, categoryId: true } }),
  ]);
  return { branches, categories, existing };
}

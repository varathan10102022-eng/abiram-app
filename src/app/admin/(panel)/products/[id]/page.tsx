import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { StatusBadge } from "@/components/ui";
import { ReviewEditor } from "@/app/catalog/products/[id]/review-editor";
import { loadReviewProduct } from "@/app/catalog/products/[id]/data";
import { OptionsEditor, type OptionView } from "./options-editor";

export const metadata: Metadata = { title: "Edit product" };

/** Master admin: everything about one product — details, colours, sizes, prices and photos. */
export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const { id } = await params;
  const [loaded, variants] = await Promise.all([
    loadReviewProduct(id),
    db.productVariant.findMany({
      where: { productId: id },
      orderBy: { sortOrder: "asc" },
      include: { stock: { select: { quantity: true } }, product: { select: { mrp: true, sellingPrice: true, minSellingPrice: true } } },
    }),
  ]);
  if (!loaded) notFound();
  const { product, data, categories } = loaded;

  const options: OptionView[] = variants.map((v) => {
    const min = v.minSellingPrice ?? v.product.minSellingPrice;
    return {
      variantId: v.id,
      sku: v.sku,
      colorName: v.colorName,
      colorHex: v.colorHex,
      sizeLabel: v.sizeLabel,
      mrp: toNumber(v.mrp ?? v.product.mrp),
      selling: toNumber(v.sellingPrice ?? v.product.sellingPrice),
      min: min === null ? null : toNumber(min),
      stock: v.stock.reduce((n, s) => n + s.quantity, 0),
    };
  });
  // Remount the editors when colours are added or removed, so they show the new list.
  const key = variants.map((v) => v.id).join(",");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin/stock" className="text-sm text-brand hover:underline">← Stock sheet</Link>
        {product.status === "PUBLISHED" && (
          <Link href={`/products/${product.id}`} target="_blank" className="text-sm text-brand hover:underline">View on website ↗</Link>
        )}
      </div>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Edit {product.name}</h1>
        <StatusBadge status={product.status} />
        <span className="font-mono text-sm text-muted">{product.sku}</span>
      </div>

      <ReviewEditor
        key={key}
        product={data}
        categories={categories}
        afterDetails={<OptionsEditor key={key} productId={product.id} options={options} />}
      />
    </>
  );
}

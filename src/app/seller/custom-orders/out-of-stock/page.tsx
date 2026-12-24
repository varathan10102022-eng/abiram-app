import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { OUT_OF_STOCK_VARIANT } from "@/lib/shop";
import { variantLabel } from "@/lib/variants";
import { PageHeader } from "@/components/ui";
import { OutOfStockQuotation } from "./out-of-stock-quotation";

export const metadata: Metadata = { title: "Quotation for out-of-stock products" };

/** Only products no showroom has: pick for a customer and make a quotation before production is asked. */
export default async function OutOfStockPage() {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no showroom set. Ask the master admin to set one on the Staff page.</p>;
  const variants = await db.productVariant.findMany({
    where: OUT_OF_STOCK_VARIANT,
    orderBy: [{ product: { category: { sortOrder: "asc" } } }, { product: { name: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true, sku: true, colorName: true, sizeLabel: true, sellingPrice: true,
      images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      product: {
        select: {
          name: true, sellingPrice: true,
          category: { select: { name: true } },
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          _count: { select: { variants: true } },
        },
      },
    },
  });
  return (
    <>
      <PageHeader
        title="Out-of-stock products"
        subtitle="Not in any showroom. Pick what the customer wants and make a quotation."
        actions={<Link href="/seller/custom-orders" className="text-sm text-brand hover:underline">← Custom orders</Link>}
      />
      <OutOfStockQuotation
        branchName={user.branchName ?? "your showroom"}
        options={variants.map((v) => ({
          variantId: v.id,
          name: v.product.name,
          label: v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
          sku: v.sku,
          category: v.product.category.name,
          imageUrl: v.images[0]?.url ?? v.product.images[0]?.url ?? null,
          price: toNumber(v.sellingPrice ?? v.product.sellingPrice),
        }))}
      />
    </>
  );
}

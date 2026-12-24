import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCustomCategories } from "@/lib/custom-orders";
import { SHOP_PRODUCT } from "@/lib/shop";
import { PageHeader } from "@/components/ui";
import { NewCustomOrder } from "./new-custom-order";

export const metadata: Metadata = { title: "New custom order" };

/** Starts with "is it our old product?"; ?like=<product> comes from an out-of-stock product and skips that. */
export default async function NewCustomOrderPage({ searchParams }: PageProps<"/seller/custom-orders/new">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no showroom set. Ask the master admin to set one on the Staff page.</p>;
  const { like } = await searchParams;
  const [categories, product] = await Promise.all([
    getCustomCategories(),
    typeof like === "string" ? db.product.findFirst({ where: { id: like, ...SHOP_PRODUCT }, select: { name: true, sku: true, categoryId: true } }) : null,
  ]);
  return (
    <>
      <PageHeader
        title="New custom order"
        subtitle={product ? `Like ${product.name} (${product.sku}), made for this customer.` : "For a product that is not in stock."}
        actions={<Link href="/seller/custom-orders" className="text-sm text-brand hover:underline">← Custom orders</Link>}
      />
      <NewCustomOrder
        categories={categories.map((c) => ({ id: c.id, name: c.name, sizes: c.subcategories.map((s) => s.name) }))}
        like={product ? { categoryId: product.categoryId, notes: `Like our ${product.name} (${product.sku})` } : null}
      />
    </>
  );
}

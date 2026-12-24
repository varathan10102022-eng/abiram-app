import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "@/app/seller/products/new/product-form";

export const metadata: Metadata = { title: "Add product" };

/** Catalog admin adds a product; it lands in Pending review, where they finish the photos and publish it. */
export default async function CatalogNewProductPage() {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN");
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });

  if (!user.branchId) {
    return <p className="text-sm text-red-700">Your account has no showroom set, so the opening stock has nowhere to go. Ask the master admin to set one on the Staff page.</p>;
  }
  return (
    <>
      <PageHeader
        title="Add product"
        subtitle={`Saved to Pending review — open it there to finish the photos and publish. The quantity is ${user.branchName}'s stock; change other showrooms on the Stock sheet.`}
        actions={<Link href="/catalog" className="text-sm text-brand hover:underline">← Pending review</Link>}
      />
      <ProductForm categories={categories} branchName={user.branchName ?? "your showroom"} submitLabel="Save product" />
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "./product-form";

export const metadata: Metadata = { title: "Add product" };

/** Sellers add products with four photos; the catalog admin edits the photos and publishes. */
export default async function NewProductPage() {
  const user = await requireRole("SELLER");
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });

  if (!user.branchId) {
    return <p className="text-sm text-red-700">Your account has no showroom set. Ask the master admin to set one on the Staff page.</p>;
  }
  return (
    <>
      <PageHeader
        title="Add product"
        subtitle={`Goes to the catalog admin for review before it appears on the website. The quantity is ${user.branchName}'s stock.`}
        actions={<Link href="/seller/products" className="text-sm text-brand hover:underline">← My products</Link>}
      />
      <ProductForm categories={categories} branchName={user.branchName ?? "your showroom"} />
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { formatDate, formatINR } from "@/lib/format";
import { StatusBadge } from "@/components/ui";
import { ReviewEditor } from "./review-editor";
import { loadReviewProduct } from "./data";

export const metadata: Metadata = { title: "Review product" };

export default async function ReviewProductPage({ params }: PageProps<"/catalog/products/[id]">) {
  await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const { id } = await params;

  const loaded = await loadReviewProduct(id);
  if (!loaded) notFound();
  const { product, data, categories } = loaded;

  return (
    <>
      <Link href="/catalog" className="text-sm text-brand hover:underline">← Review queue</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <StatusBadge status={product.status} />
      </div>

      <dl className="mb-6 grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted">SKU</dt>
          <dd className="font-mono">{product.sku}</dd>
        </div>
        <div>
          <dt className="text-muted">MRP / selling</dt>
          <dd>
            {formatINR(product.sellingPrice)} <span className="text-muted line-through">{formatINR(product.mrp)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Submitted by</dt>
          <dd>
            {product.submittedBy?.name ?? "—"}
            {product.submittedBy?.branch && <span className="block text-xs text-muted">{product.submittedBy.branch.name}</span>}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Submitted</dt>
          <dd>{formatDate(product.createdAt)}</dd>
        </div>
      </dl>

      {product.status === "RETURNED" && (
        <p className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200">
          Returned to the seller{product.reviewedBy ? ` by ${product.reviewedBy.name}` : ""}: {product.reviewNote}
        </p>
      )}
      {product.status === "PUBLISHED" && (
        <p className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          Live on the website since {product.publishedAt ? formatDate(product.publishedAt) : "—"}. You can still fix details
          and replace photos.
        </p>
      )}

      <ReviewEditor product={data} categories={categories} />
    </>
  );
}

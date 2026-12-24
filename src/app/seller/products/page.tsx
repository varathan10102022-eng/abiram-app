import { smallPhoto } from "@/lib/photo-small";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { PageHeader, StatusBadge } from "@/components/ui";
import { variantLabel } from "@/lib/variants";

export const metadata: Metadata = { title: "My products" };

export default async function MyProductsPage({ searchParams }: PageProps<"/seller/products">) {
  const user = await requireRole("SELLER");
  const { created } = await searchParams;

  const products = await db.product.findMany({
    where: { submittedById: user.id },
    include: {
      category: true,
      images: { where: { isPrimary: true }, take: 1 },
      variants: {
        orderBy: { sortOrder: "asc" },
        include: {
          _count: { select: { images: true } },
          stock: { where: { branchId: user.branchId ?? undefined } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="My products"
        subtitle="Products you have added and their review status."
        actions={
          <Link href="/seller/products/new" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            + Add product
          </Link>
        }
      />

      {typeof created === "string" && (
        <p className="mb-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          Product <strong className="font-mono">{created}</strong> was submitted. The catalog admin will review it.
        </p>
      )}

      {products.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          You haven&apos;t added any products yet.
        </p>
      ) : (
        <ul className="grid gap-3">
          {products.map((p) => {
            const highlight = p.sku === created;
            return (
              <li
                key={p.id}
                className={`flex gap-4 rounded-xl border bg-surface p-3 ${highlight ? "border-emerald-300 ring-2 ring-emerald-100" : "border-border"}`}
              >
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
                  {p.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                    <img src={smallPhoto(p.images[0].url)} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs text-muted">No photo</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium">{p.name}</h2>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-sm text-muted">
                    <span className="font-mono">{p.sku}</span> · {p.category.name} · {formatINR(p.sellingPrice)}{" "}
                    <span className="line-through">{formatINR(p.mrp)}</span> · added {formatDate(p.createdAt)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {p.variants.map((v) => (
                      <span key={v.id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs">
                        <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: v.colorHex ?? "#ccc" }} />
                        {variantLabel(v)} · qty {v.stock[0]?.quantity ?? 0} · {v._count.images} photos
                      </span>
                    ))}
                  </div>
                  {p.reviewNote && p.status === "RETURNED" && (
                    <p className="text-sm text-red-800">Catalog admin: {p.reviewNote}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

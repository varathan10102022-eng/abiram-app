import { smallPhoto } from "@/lib/photo-small";
import type { Metadata } from "next";
import Link from "next/link";
import type { ProductStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { PageHeader, StatusBadge } from "@/components/ui";
import { variantLabel } from "@/lib/variants";

export const metadata: Metadata = { title: "Catalog admin" };

const TABS: { status: ProductStatus; label: string; subtitle: string }[] = [
  { status: "PENDING_REVIEW", label: "Pending review", subtitle: "New products waiting for photos and checks before they go live, newest first." },
  { status: "RETURNED", label: "Returned", subtitle: "Sent back to the seller for corrections." },
  { status: "PUBLISHED", label: "Published", subtitle: "Live on the website and in the stock list." },
];

export default async function CatalogDashboard({ searchParams }: PageProps<"/catalog">) {
  const me = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT");
  const { status: statusParam, done, sku } = await searchParams;
  const tab = TABS.find((t) => t.status === statusParam) ?? TABS[0];

  const [products, counts] = await Promise.all([
    db.product.findMany({
      where: { status: tab.status },
      include: {
        category: true,
        submittedBy: { include: { branch: true } },
        images: { where: { isPrimary: true }, take: 1 },
        variants: {
          orderBy: { sortOrder: "asc" },
          include: { _count: { select: { images: { where: { kind: "CATALOG" } } } } },
        },
        _count: { select: { images: true } },
      },
      // Newest first so a just-submitted product is at the top.
      orderBy: tab.status === "PUBLISHED" ? { publishedAt: "desc" } : { updatedAt: "desc" },
    }),
    db.product.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s: ProductStatus) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHeader
        title="Catalog"
        subtitle={tab.subtitle}
        actions={
          // Accountants review and approve products; adding one is for the catalog admin and master admin.
          me.role !== "ACCOUNTANT" ? (
            <Link href="/catalog/products/new" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
              + Add product
            </Link>
          ) : undefined
        }
      />

      {typeof done === "string" && typeof sku === "string" && (
        <p
          className={`mb-6 rounded-lg px-4 py-3 text-sm ring-1 ${
            done === "returned" ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-900 ring-emerald-200"
          }`}
        >
          <strong className="font-mono">{sku}</strong>{" "}
          {done === "published"
            ? "is published and now visible on the website."
            : done === "added"
              ? "was saved. Open it below to add the catalog photos and publish it."
              : "was returned to the seller for corrections."}
        </p>
      )}

      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-border" aria-label="Catalog status">
        {TABS.map((t) => {
          const active = t.status === tab.status;
          return (
            <Link
              key={t.status}
              href={t.status === "PENDING_REVIEW" ? "/catalog" : `/catalog?status=${t.status}`}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                active ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {t.label}{" "}
              <span
                className={`ml-1 rounded-full px-1.5 text-xs ${
                  t.status === "PENDING_REVIEW" && countOf(t.status) > 0 ? "bg-amber-100 text-amber-900" : "bg-stone-100"
                }`}
              >
                {countOf(t.status)}
              </span>
            </Link>
          );
        })}
      </nav>

      {products.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Nothing here.</p>
      ) : (
        <ul className="grid gap-3">
          {products.map((p) => {
            const catalogReady = p.variants.every((v) => v._count.images >= 4);
            return (
              <li key={p.id}>
                <Link
                  href={`/catalog/products/${p.id}`}
                  className={`flex gap-4 rounded-xl border bg-surface p-3 hover:border-brand hover:shadow-sm ${
                    p.sku === sku ? "border-emerald-300 ring-2 ring-emerald-100" : "border-border"
                  }`}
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
                      <h3 className="font-medium">{p.name}</h3>
                      <StatusBadge status={p.status} />
                      {p.status === "PENDING_REVIEW" && (
                        <span className={`text-xs ${catalogReady ? "text-emerald-700" : "text-muted"}`}>
                          {catalogReady ? "Catalog photos ready" : "Catalog photos needed"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted">
                      <span className="font-mono">{p.sku}</span> · {p.category.name}
                      {p.type && ` · ${p.type}`}
                      {p.size && ` · ${p.size}`}
                    </p>
                    <p className="text-sm">
                      {p.variants.some((v) => v.sellingPrice !== null) && "from "}
                      {formatINR(p.sellingPrice)} <span className="text-muted line-through">{formatINR(p.mrp)}</span>
                      <span className="text-muted"> · {p._count.images} photos</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {p.variants.map((v) => (
                        <span key={v.id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs">
                          <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: v.colorHex ?? "#ccc" }} />
                          {variantLabel(v)}
                        </span>
                      ))}
                    </div>
                    {p.status === "RETURNED" && p.reviewNote && <p className="text-sm text-red-800">Note: {p.reviewNote}</p>}
                    <p className="text-xs text-muted">
                      Submitted by {p.submittedBy?.name ?? "—"}
                      {p.submittedBy?.branch && ` (${p.submittedBy.branch.name})`} on {formatDate(p.createdAt)}
                    </p>
                  </div>
                  <span className="self-center text-sm text-brand">{p.status === "PENDING_REVIEW" ? "Review →" : "Open →"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

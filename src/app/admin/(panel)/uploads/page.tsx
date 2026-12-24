import { smallPhoto } from "@/lib/photo-small";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";
import { getUploadReport, parseUploadFilters, UPLOAD_PERIOD_LABEL, type UploadPeriod } from "@/lib/upload-report";
import { PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Seller uploads" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Owner: how many products and photos each seller uploaded, and what waits for the catalog admin. */
export default async function UploadsPage({ searchParams }: PageProps<"/admin/uploads">) {
  await connection();
  await requireRole("MASTER_ADMIN");
  const f = parseUploadFilters(await searchParams);
  const d = await getUploadReport(f);

  const href = (change: Partial<{ period: UploadPeriod; seller: string | null; waiting: boolean }>) => {
    const next = { period: f.period, seller: d.seller?.id ?? null, waiting: f.waiting, ...change };
    const q = new URLSearchParams();
    if (next.period !== "all") q.set("period", next.period);
    if (next.seller) q.set("seller", next.seller);
    if (next.waiting) q.set("show", "waiting");
    const s = q.toString();
    return `/admin/uploads${s ? `?${s}` : ""}`;
  };
  const card = (active: boolean) => `rounded-xl border bg-surface p-3 sm:p-4 ${active ? "border-brand ring-1 ring-brand" : "border-border hover:border-brand"}`;
  const maxCat = Math.max(1, ...d.categories.map((c) => c.products));

  return (
    <>
      <PageHeader title="Seller uploads" subtitle="Products and photos each seller added, and what is waiting for the catalog admin." />

      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Period">
        {(Object.keys(UPLOAD_PERIOD_LABEL) as UploadPeriod[]).map((p) => (
          <Link
            key={p}
            href={href({ period: p, waiting: false })}
            scroll={false}
            aria-current={!f.waiting && f.period === p ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm ${f.period === p ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
          >
            {UPLOAD_PERIOD_LABEL[p]}
          </Link>
        ))}
      </nav>

      {d.seller && (
        <p className="mb-4 text-sm">
          Seller: <span className="font-medium">{d.seller.name}</span> ·{" "}
          <Link href={href({ seller: null })} scroll={false} className="text-brand hover:underline">
            all sellers
          </Link>
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3">
        <Link href={href({ waiting: false })} scroll={false} className={card(!f.waiting)}>
          <span className="block text-sm text-muted">Products uploaded</span>
          <span className="mt-1 block text-2xl font-semibold tabular-nums">{d.total.products}</span>
          <span className="mt-1 block text-xs text-muted">
            {plural(d.total.photos, "photo")} · {UPLOAD_PERIOD_LABEL[f.period].toLowerCase()}
          </span>
        </Link>
        <Link href={href({ waiting: true })} scroll={false} className={card(f.waiting)}>
          <span className="block text-sm text-muted">Pending review</span>
          <span className={`mt-1 block text-2xl font-semibold tabular-nums ${d.total.waiting ? "text-amber-700" : ""}`}>{d.total.waiting}</span>
          <span className="mt-1 block text-xs text-muted">with the catalog admin now</span>
        </Link>
      </div>

      {/* Waiting products come first, so tapping "Pending review" shows them straight away. */}
      <div className="flex flex-col gap-6">
        <section>
          <h2 className="mb-2 text-base font-semibold">By seller</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {d.sellers.map((s) => {
              const chosen = d.seller?.id === s.id;
              return (
                <li key={s.id}>
                  <Link
                    href={href({ seller: chosen ? null : s.id })}
                    scroll={false}
                    aria-current={chosen ? "true" : undefined}
                    className={`flex items-center gap-3 px-4 py-3 ${chosen ? "bg-brand-soft" : "hover:bg-brand-soft/40"}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{s.name}</span>
                      <span className="block text-xs text-muted">
                        {[s.role && s.role !== "SELLER" ? ROLE_LABEL[s.role] : null, s.showroom].filter(Boolean).join(" · ")}
                      </span>
                      {s.waiting > 0 && (
                        <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{s.waiting} pending review</span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-lg font-semibold tabular-nums">{s.products}</span>
                      <span className="block text-[11px] text-muted">{s.products === 1 ? "product" : "products"}</span>
                      <span className="block text-[11px] text-muted">{plural(s.photos, "photo")}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {!f.waiting && d.categories.length > 0 && (
          <section>
            <h2 className="mb-2 text-base font-semibold">By category</h2>
            <ul className="space-y-3 rounded-xl border border-border bg-surface p-4">
              {d.categories.map((c) => (
                <li key={c.id}>
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{c.name}</span>
                    <span className="tabular-nums text-muted">
                      {plural(c.products, "product")} · {plural(c.photos, "photo")}
                    </span>
                  </span>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-background">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${(c.products / maxCat) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={f.waiting ? "order-first" : undefined}>
          <h2 className="mb-2 text-base font-semibold">
            {f.waiting ? "Pending review" : "By product"}{" "}
            <span className="font-normal text-muted">
              · {d.listTotal > d.list.length ? `${f.waiting ? "oldest" : "newest"} ${d.list.length} of ${d.listTotal}` : d.listTotal}
            </span>
          </h2>
          {d.list.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
              {f.waiting ? "Nothing is waiting for the catalog admin." : "No products uploaded for this choice."}
            </p>
          ) : (
            <ul className="space-y-2">
              {d.list.map((p) => (
                <li key={p.id}>
                  <Link href={`/catalog/products/${p.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 hover:border-brand">
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-background">
                      {p.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- small thumbnails, same as the stock sheet
                        <img src={smallPhoto(p.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {p.category} · <span className="font-mono">{p.sku}</span>
                      </span>
                      <span className="block text-xs text-muted">
                        {p.uploader} · {formatDate(p.uploadedAt)}
                      </span>
                      <span className="mt-1 block">
                        <StatusBadge status={p.status} />
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-lg font-semibold tabular-nums">{p.photos}</span>
                      <span className="block text-[11px] text-muted">{p.photos === 1 ? "photo" : "photos"}</span>
                      <span className="block text-[11px] text-muted">{plural(p.colours, "colour")}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

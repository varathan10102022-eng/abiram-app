import { smallPhoto } from "@/lib/photo-small";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { getMostQuoted, openShowrooms, parseQuoteFilters, QUOTE_PERIOD_LABEL, type QuotePeriod } from "@/lib/owner-reports";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Most quoted" };

/** Owner: which products customers ask prices for most, by showroom and by category. */
export default async function MostQuotedPage({ searchParams }: PageProps<"/admin/most-quoted">) {
  await connection();
  await requireRole("MASTER_ADMIN");
  const f = parseQuoteFilters(await searchParams);
  const [d, showrooms] = await Promise.all([getMostQuoted(f), openShowrooms()]);

  const href = (change: Partial<{ period: QuotePeriod; branch: string | null; category: string | null }>) => {
    const next = { period: f.period, branch: f.branchId, category: f.categoryId, ...change };
    const q = new URLSearchParams();
    if (next.period !== "month") q.set("period", next.period);
    if (next.branch) q.set("branch", next.branch);
    if (next.category) q.set("category", next.category);
    const s = q.toString();
    return `/admin/most-quoted${s ? `?${s}` : ""}`;
  };
  const pill = (to: string, active: boolean, label: string) => (
    <Link
      key={to + label}
      href={to}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${active ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
    >
      {label}
    </Link>
  );
  const maxCat = Math.max(1, ...d.categories.map((c) => c.quotes));
  const chosenCategory = f.categoryId ? d.allCategories.find((c) => c.id === f.categoryId)?.name : null;

  return (
    <>
      <PageHeader title="Most quoted" subtitle="Products customers asked prices for most — and how many of those quotations became sales." />

      <div className="mb-5 space-y-2">
        <div className="flex flex-wrap gap-2">{(Object.keys(QUOTE_PERIOD_LABEL) as QuotePeriod[]).map((p) => pill(href({ period: p }), f.period === p, QUOTE_PERIOD_LABEL[p]))}</div>
        <div className="flex flex-wrap gap-2">
          {pill(href({ branch: null }), !f.branchId, "All showrooms")}
          {showrooms.map((s) => pill(href({ branch: s.id }), f.branchId === s.id, s.name))}
        </div>
        {chosenCategory && (
          <p className="text-sm">
            Category: <span className="font-medium">{chosenCategory}</span> ·{" "}
            <Link href={href({ category: null })} scroll={false} className="text-brand hover:underline">
              all categories
            </Link>
          </p>
        )}
      </div>

      {d.quotations === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">No quotations for this choice yet.</p>
      ) : (
        <>
          {!f.categoryId && (
            <section className="mb-6">
              <h2 className="mb-2 text-base font-semibold">By category</h2>
              <ul className="space-y-1.5 rounded-xl border border-border bg-surface p-3">
                {d.categories.map((c) => (
                  <li key={c.id}>
                    <Link href={href({ category: c.id })} scroll={false} className="block rounded-lg p-1.5 hover:bg-brand-soft/50">
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{c.name}</span>
                        <span className="tabular-nums text-muted">
                          {c.quotes} quote{c.quotes === 1 ? "" : "s"} · {c.pieces} pc
                        </span>
                      </span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-background">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${(c.quotes / maxCat) * 100}%` }} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 text-base font-semibold">
              Top products <span className="font-normal text-muted">· {d.quotations} quotation{d.quotations === 1 ? "" : "s"}</span>
            </h2>
            <ol className="space-y-2">
              {d.top.slice(0, 30).map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
                  <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted">{i + 1}</span>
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
                      {p.pieces} pc · {formatINR(p.value)} quoted
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-semibold tabular-nums">{p.quotes}</span>
                    <span className="block text-[11px] text-muted">quote{p.quotes === 1 ? "" : "s"}</span>
                    <span className={`block text-[11px] ${p.sold ? "text-emerald-700" : "text-muted"}`}>{p.sold} sold</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  );
}

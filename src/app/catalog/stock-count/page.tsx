import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { countingOrder } from "@/lib/stock-count-list";
import { getStockSheet } from "@/lib/stock-sheet";
import { variantLabel } from "@/lib/variants";
import { PageHeader } from "@/components/ui";
import { StartCountButton } from "./buttons";
import { CountList, type Counted } from "./count-list";

export const metadata: Metadata = { title: "Stock count" };

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const linkButton = "flex min-h-12 items-center justify-center rounded-lg border border-brand px-4 text-base font-medium text-brand hover:bg-brand-soft";

/** The catalog admin's physical stock count: choose a showroom, count item by item, then see what changed. */
export default async function StockCountPage({ searchParams }: PageProps<"/catalog/stock-count">) {
  await requireRole("CATALOG_ADMIN");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  if (one("report")) return <Report id={one("report")} />;

  const open = one("branch")
    ? await db.stockCount.findUnique({
        where: { openKey: one("branch") },
        include: { branch: { select: { name: true } }, items: { select: { variantId: true, quantity: true, adjustment: true } } },
      })
    : null;
  if (!open) return <Showrooms />;

  const sheet = await getStockSheet({ branchId: open.branchId, categoryId: null, q: "", show: "all" });
  const counted: Counted = Object.fromEntries(open.items.map((i) => [i.variantId, { quantity: i.quantity, adjustment: i.adjustment }]));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`Stock count: ${open.branch.name}`}
        subtitle="Count the pieces, then tap Correct or change the number. Each item is saved straight away, so you can stop and continue later."
        actions={<Link href={`/catalog/stock-count/print?branch=${open.branchId}`} className="py-2 text-sm font-medium text-brand hover:underline">🖨 Print stock paper</Link>}
      />
      <CountList countId={open.id} branchId={open.branchId} categories={countingOrder(sheet.groups)} counted={counted} firstCategory={one("category")} />
    </div>
  );
}

async function Showrooms() {
  const [branches, open, finished] = await Promise.all([
    db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.stockCount.findMany({ where: { finishedAt: null }, select: { branchId: true, startedAt: true, _count: { select: { items: true } } } }),
    db.stockCount.findMany({
      where: { finishedAt: { not: null } },
      orderBy: { finishedAt: "desc" },
      take: 10,
      select: { id: true, finishedAt: true, branch: { select: { name: true } }, _count: { select: { items: true } } },
    }),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Stock count" subtitle="Print the paper, walk around the showroom and mark it, then enter the numbers here. Or count straight on the phone." />
      <ul className="space-y-3">
        {branches.map((b) => {
          const o = open.find((x) => x.branchId === b.id);
          return (
            <li key={b.id} className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div>
                <h2 className="text-lg font-semibold">{b.name}</h2>
                {o && <p className="text-sm text-muted">Started {dateTime.format(o.startedAt)}. {o._count.items} counted so far.</p>}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <StartCountButton branchId={b.id} label={o ? "Continue counting" : "Start stock count"} />
                <Link href={`/catalog/stock-count/print?branch=${b.id}`} className={linkButton}>🖨 Print stock paper</Link>
              </div>
            </li>
          );
        })}
      </ul>
      {finished.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">Finished counts</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {finished.map((f) => (
              <li key={f.id}>
                <Link href={`/catalog/stock-count?report=${f.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-brand-soft">
                  <span>
                    <span className="block font-medium">{f.branch.name}</span>
                    <span className="block text-sm text-muted">{dateTime.format(f.finishedAt!)} · {f._count.items} counted</span>
                  </span>
                  <span className="whitespace-nowrap text-sm text-brand">See changes →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function Report({ id }: { id: string }) {
  const count = await db.stockCount.findUnique({
    where: { id },
    include: {
      branch: { select: { name: true } },
      startedBy: { select: { name: true } },
      items: { include: { variant: { select: { sku: true, colorName: true, sizeLabel: true, product: { select: { name: true } } } } }, orderBy: { variant: { sku: "asc" } } },
    },
  });
  if (!count?.finishedAt) notFound();
  const changed = count.items.filter((i) => i.adjustment !== 0);
  const facts = [
    ["Counted", count.items.length],
    ["Correct", count.items.length - changed.length],
    ["Changed", changed.length],
    ["Not counted", count.notCounted ?? 0],
  ] as const;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Count finished: ${count.branch.name}`} subtitle={`${dateTime.format(count.finishedAt)} · ${count.startedBy.name}`} />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(([label, n]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mb-3 mt-6 text-lg font-semibold">What changed</h2>
      {changed.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">Nothing. Every counted item matched the system.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {changed.map((i) => (
            <li key={i.id} className="flex items-start justify-between gap-3 p-4">
              <span className="min-w-0">
                <span className="block font-medium">{i.variant.product.name}</span>
                <span className="block text-sm text-muted">
                  <span className="font-mono">{i.variant.sku}</span>
                  {variantLabel(i.variant) !== "Standard" && ` · ${variantLabel(i.variant)}`}
                </span>
              </span>
              <span className={`whitespace-nowrap font-semibold tabular-nums ${i.adjustment > 0 ? "text-emerald-700" : "text-red-700"}`}>
                {i.quantity - i.adjustment} → {i.quantity}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link href="/catalog/stock-count" className={`mt-6 ${linkButton}`}>Back to Stock count</Link>
    </div>
  );
}

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { CategoryRateRow, ModelRates } from "./rate-forms";

export const metadata: Metadata = { title: "Piece rates" };

/** What is paid per piece made, set once by the production supervisor: per category, and per model where it differs. */
export default async function PieceRatesPage() {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const [categories, categoryRates, modelRates] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.pieceRate.findMany({ where: { productId: null }, select: { categoryId: true, amount: true } }),
    db.pieceRate.findMany({
      where: { productId: { not: null } },
      select: { id: true, productId: true, amount: true, product: { select: { name: true, sku: true } }, category: { select: { name: true } } },
      orderBy: { product: { name: "asc" } },
    }),
  ]);
  const byCategory = new Map(categoryRates.map((r) => [r.categoryId, r.amount]));
  const set = categories.filter((c) => byCategory.has(c.id)).length;

  return (
    <>
      <h1 className="text-2xl font-semibold">Piece rates</h1>
      <p className="mb-4 text-sm text-muted">The amount paid for each piece made. Set it once per category; give a single model its own rate where it differs (a model&apos;s rate is used instead of its category&apos;s).</p>

      <section className="mb-8">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">By category</h2>
          <span className="text-xs text-muted">{set} of {categories.length} set</span>
        </div>
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {categories.map((c) => (
            <CategoryRateRow key={c.id} id={c.id} name={c.name} amount={byCategory.get(c.id) ?? null} />
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-base font-semibold">Specific models</h2>
        <ModelRates
          rates={modelRates.flatMap((r) => (r.productId ? [{ id: r.id, productId: r.productId, name: r.product!.name, sku: r.product!.sku, category: r.category.name, amount: r.amount }] : []))}
        />
      </section>
    </>
  );
}

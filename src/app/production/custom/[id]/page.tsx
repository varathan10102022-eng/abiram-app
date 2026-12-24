import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getCustomOrder } from "@/lib/custom-orders";
import { CustomOrderDetails, CustomStatus } from "@/components/custom-order-details";
import { ProductionAnswer } from "./production-answer";

export const metadata: Metadata = { title: "Custom order" };

/** Production in-charge: look at the photos and measurements, then say yes with the days, or send it back. */
export default async function ProductionCustomOrderPage({ params }: PageProps<"/production/custom/[id]">) {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  const o = await getCustomOrder((await params).id);
  if (!o) notFound();
  return (
    <div className="max-w-3xl">
      <Link href="/production" className="text-sm text-brand hover:underline">← Pending orders</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{o.name}</h1>
        <CustomStatus status={o.status} />
        <span className="font-mono text-sm text-muted">{o.orderNo}</span>
      </div>
      {o.production && (
        <p className="mb-5">
          <Link href={`/production/${o.production.id}`} className="inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">Open job card {o.production.orderNo}</Link>
        </p>
      )}
      <CustomOrderDetails o={o} />
      {o.status === "PRODUCTION_REVIEW" && <ProductionAnswer id={o.id} />}
    </div>
  );
}

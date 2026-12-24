import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getCustomOrder } from "@/lib/custom-orders";
import { CustomOrderDetails, CustomStatus } from "@/components/custom-order-details";
import { CatalogAnswer } from "./catalog-answer";

export const metadata: Metadata = { title: "Custom order" };

export default async function CatalogCustomOrderPage({ params }: PageProps<"/catalog/custom/[id]">) {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN");
  const o = await getCustomOrder((await params).id);
  if (!o) notFound();
  return (
    <div className="max-w-3xl">
      <Link href="/catalog/custom" className="text-sm text-brand hover:underline">← Custom orders</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{o.name}</h1>
        <CustomStatus status={o.status} />
        <span className="font-mono text-sm text-muted">{o.orderNo}</span>
      </div>
      {user.role === "MASTER_ADMIN" && (o.status === "PRODUCTION_REVIEW" || o.production) && (
        <p className="mb-5">
          <Link href={o.production ? `/production/${o.production.id}` : `/production/custom/${o.id}`} className="text-sm font-medium text-brand hover:underline">
            {o.production ? `Open job card ${o.production.orderNo} →` : "Answer for production →"}
          </Link>
        </p>
      )}
      <CustomOrderDetails o={o} />
      {o.status === "CATALOG_REVIEW" && <CatalogAnswer id={o.id} name={o.name} />}
    </div>
  );
}

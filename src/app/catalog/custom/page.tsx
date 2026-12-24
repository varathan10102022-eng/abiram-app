import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listCustomOrders } from "@/lib/custom-orders";
import { PageHeader } from "@/components/ui";
import { CustomOrderList } from "@/components/custom-order-details";

export const metadata: Metadata = { title: "Custom orders" };

/** Catalog admin and owner: custom orders waiting for the last approval, then all the others. */
export default async function CatalogCustomOrdersPage() {
  await requireRole("CATALOG_ADMIN", "MASTER_ADMIN");
  const [waiting, rest] = await Promise.all([
    listCustomOrders({ status: "CATALOG_REVIEW" }, { oldestFirst: true }),
    listCustomOrders({ status: { not: "CATALOG_REVIEW" } }),
  ]);
  return (
    <>
      <PageHeader title="Custom orders" subtitle="Products made for one customer. Production approves first, then the catalog admin, and then the factory starts." />
      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">
          Waiting for catalog admin <span className={waiting.length ? "text-amber-700" : "text-muted"}>({waiting.length})</span>
        </h2>
        <CustomOrderList orders={waiting} base="/catalog/custom" empty="Nothing to approve." />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">All others</h2>
        <CustomOrderList orders={rest} base="/catalog/custom" empty="No other custom orders." />
      </section>
    </>
  );
}

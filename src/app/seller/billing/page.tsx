import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { listBilling, parseBillingTab } from "@/lib/billing";
import { PageHeader } from "@/components/ui";
import { BillingList } from "@/components/billing-list";

export const metadata: Metadata = { title: "Billing" };

export default async function SellerBillingPage({ searchParams }: PageProps<"/seller/billing">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  const tab = parseBillingTab((await searchParams).tab);
  const data = await listBilling(user.branchId, tab);
  return (
    <>
      <PageHeader
        title="Billing"
        subtitle="Quotations, and invoices once the customer pays."
        actions={
          <Link href="/" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            + New quotation
          </Link>
        }
      />
      <p className="-mt-2 mb-4 text-xs text-muted">New quotation: in the store, tap “Add to list” on the products the customer picks, then open Customer list → Make quotation.</p>
      <BillingList data={data} tab={tab} basePath="/seller/billing" base="/seller" showBranch={false} />
    </>
  );
}

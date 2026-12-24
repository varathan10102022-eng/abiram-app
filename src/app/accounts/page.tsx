import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listBilling, parseBillingTab } from "@/lib/billing";
import { PageHeader } from "@/components/ui";
import { BillingList } from "@/components/billing-list";

export const metadata: Metadata = { title: "Billing" };

/** Accountant home: quotations and invoices from every showroom. */
export default async function AccountsBillingPage({ searchParams }: PageProps<"/accounts">) {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const tab = parseBillingTab((await searchParams).tab);
  const data = await listBilling(null, tab);
  return (
    <>
      <PageHeader title="Billing" subtitle="Quotations and invoices from all showrooms. Open an invoice to record a payment or print it." />
      <BillingList data={data} tab={tab} basePath="/accounts" base="/accounts" showBranch />
    </>
  );
}

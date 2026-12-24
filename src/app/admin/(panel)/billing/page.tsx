import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listBilling, parseBillingTab } from "@/lib/billing";
import { PageHeader } from "@/components/ui";
import { BillingList } from "@/components/billing-list";

export const metadata: Metadata = { title: "Billing" };

export default async function AdminBillingPage({ searchParams }: PageProps<"/admin/billing">) {
  await requireRole("MASTER_ADMIN");
  const tab = parseBillingTab((await searchParams).tab);
  const data = await listBilling(null, tab);
  return (
    <>
      <PageHeader title="Billing" subtitle="Quotations and bills (invoices) from both showrooms." />
      <BillingList data={data} tab={tab} basePath="/admin/billing" base="/admin" showBranch />
    </>
  );
}

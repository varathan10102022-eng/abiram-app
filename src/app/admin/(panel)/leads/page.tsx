import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listLeads, parseLeadTab } from "@/lib/leads";
import { PageHeader } from "@/components/ui";
import { LeadList } from "@/components/lead-list";

export const metadata: Metadata = { title: "Leads & visits" };

export default async function AdminLeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  await requireRole("MASTER_ADMIN");
  const sp = await searchParams;
  const focus = typeof sp.focus === "string" ? sp.focus : "";
  const tab = focus && !sp.tab ? "ALL" : parseLeadTab(sp.tab);
  const data = await listLeads(null, tab);
  return (
    <>
      <PageHeader title="Leads & visits" subtitle="Offer sign-ups and showroom visit bookings from the website, all branches." />
      <LeadList {...data} tab={tab} basePath="/admin/leads" showBranch focus={focus} />
    </>
  );
}

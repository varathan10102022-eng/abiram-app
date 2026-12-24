import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listLeads, parseLeadTab } from "@/lib/leads";
import { PageHeader } from "@/components/ui";
import { LeadList } from "@/components/lead-list";

export const metadata: Metadata = { title: "Leads & visits" };

export default async function SellerLeadsPage({ searchParams }: PageProps<"/seller/leads">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  const sp = await searchParams;
  const focus = typeof sp.focus === "string" ? sp.focus : "";
  const tab = focus && !sp.tab ? "ALL" : parseLeadTab(sp.tab);
  const data = await listLeads(user.branchId, tab);
  return (
    <>
      <PageHeader
        title="Leads & visits"
        subtitle={`People who asked for offers or booked a showroom visit at ${user.branchName}. Call them, then record what happened.`}
      />
      <LeadList {...data} tab={tab} basePath="/seller/leads" showBranch={false} focus={focus} />
    </>
  );
}

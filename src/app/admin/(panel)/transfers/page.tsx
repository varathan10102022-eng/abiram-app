import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listChallans } from "@/lib/challans";
import { ChallanList } from "@/components/challan-list";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Transfers" };

export default async function AdminTransfersPage() {
  await requireRole("MASTER_ADMIN");
  const rows = await listChallans(null, "all");
  const inTransit = rows.filter((r) => r.status === "IN_TRANSIT").length;

  return (
    <>
      <PageHeader
        title="Transfers & delivery challans"
        subtitle={`All branch-to-branch transfers. ${inTransit} currently in transit.`}
      />
      <ChallanList rows={rows} basePath="/admin/transfers" ownBranchId={null} />
    </>
  );
}

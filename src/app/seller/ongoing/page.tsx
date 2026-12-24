import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getOngoing } from "@/lib/ongoing";
import { PageHeader } from "@/components/ui";
import { OngoingOrders } from "@/components/ongoing-orders";

export const metadata: Metadata = { title: "Ongoing orders" };

export default async function SellerOngoingPage() {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  return (
    <>
      <PageHeader title="Ongoing orders" subtitle={`Everything still open for ${user.branchName}.`} />
      <OngoingOrders data={await getOngoing(user.branchId)} base="/seller" showBranch={false} canOpenProduction={false} />
    </>
  );
}

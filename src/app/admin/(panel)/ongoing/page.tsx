import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getOngoing } from "@/lib/ongoing";
import { PageHeader } from "@/components/ui";
import { OngoingOrders } from "@/components/ongoing-orders";

export const metadata: Metadata = { title: "Ongoing orders" };

export default async function AdminOngoingPage() {
  await requireRole("MASTER_ADMIN");
  return (
    <>
      <PageHeader title="Ongoing orders" subtitle="Everything still open across both showrooms and the factory." />
      <OngoingOrders data={await getOngoing(null)} base="/admin" showBranch canOpenProduction />
    </>
  );
}

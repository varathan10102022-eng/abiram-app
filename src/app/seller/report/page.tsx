import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getSellerReport } from "@/lib/seller-report";
import { PageHeader } from "@/components/ui";
import { ReportView } from "./report-view";

export const metadata: Metadata = { title: "Report" };

/** Daily / monthly report the seller sends the manager or owner on WhatsApp. */
export default async function SellerReportPage({ searchParams }: PageProps<"/seller/report">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  const period = (await searchParams).period === "month" ? "month" : "day";
  const report = await getSellerReport(user.branchId, period);
  // The preview shows when the page was loaded; Send puts in the time it is sent.
  const loadedAt = new Date().toISOString();
  return (
    <>
      <PageHeader title="Report" subtitle={`${user.branchName} · send today's or this month's numbers to the manager on WhatsApp.`} />
      <ReportView key={period} report={report} period={period} seller={user.name} loadedAt={loadedAt} />
    </>
  );
}

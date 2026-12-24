import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getProductionReport } from "@/lib/production-report";
import { ProductionReportView } from "./report-view";

export const metadata: Metadata = { title: "Daily report" };

/** The production day worked out for the supervisor to send the owner on WhatsApp. */
export default async function ProductionReportPage({ searchParams }: PageProps<"/production/report">) {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const period = (await searchParams).period === "week" ? "week" : "day";
  const report = await getProductionReport(period);
  // The preview shows when the page was loaded; Share puts in the time it is sent.
  const loadedAt = new Date().toISOString();
  return (
    <>
      <h1 className="text-2xl font-semibold">Daily report</h1>
      <p className="mb-4 text-sm text-muted">Worked out for you. Add a note and send it to the owner on WhatsApp.</p>
      <ProductionReportView key={period} report={report} period={period} who={user.name} loadedAt={loadedAt} />
    </>
  );
}

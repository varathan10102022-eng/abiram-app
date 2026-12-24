import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { countingOrder } from "@/lib/stock-count-list";
import { getStockSheet } from "@/lib/stock-sheet";
import { PrintPaper } from "./print-paper";

export const metadata: Metadata = { title: "Print stock paper" };

/** The stock on paper, to carry around the showroom and mark by hand. Same order as the Stock count page. */
export default async function PrintStockPage({ searchParams }: PageProps<"/catalog/stock-count/print">) {
  await requireRole("CATALOG_ADMIN");
  const { branch } = await searchParams;
  if (typeof branch !== "string") notFound();
  const sheet = await getStockSheet({ branchId: branch, categoryId: null, q: "", show: "all" });
  if (!sheet.branches[0]) notFound();
  const printedAt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
  return (
    <>
      <p className="mb-3 text-sm print:hidden">
        <Link href="/catalog/stock-count" className="text-brand hover:underline">← Stock count</Link>
      </p>
      <PrintPaper branchName={sheet.branches[0].name} categories={countingOrder(sheet.groups)} printedAt={printedAt} />
    </>
  );
}

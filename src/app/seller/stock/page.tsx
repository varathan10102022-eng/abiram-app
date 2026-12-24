import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { getStockSheet, parseStockFilters } from "@/lib/stock-sheet";
import { StockSheetView } from "@/components/stock-sheet-view";

export const metadata: Metadata = { title: "Stock sheet" };

export default async function SellerStockPage({ searchParams }: PageProps<"/seller/stock">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no showroom set. Ask the master admin.</p>;
  // One showroom at a time (theirs first; the other as its own tab, to ask for a transfer).
  // Only the catalog admin and master admin change quantities.
  const parsed = parseStockFilters(await searchParams, user.branchId);
  const known = parsed.branchId ? await db.branch.findUnique({ where: { id: parsed.branchId }, select: { id: true } }) : null;
  const filters = { ...parsed, branchId: known?.id ?? user.branchId };
  const sheet = await getStockSheet(filters);

  return (
    <StockSheetView
      basePath="/seller/stock"
      filters={filters}
      sheet={sheet}
      editableBranchId={user.branchId}
      ownBranchId={user.branchId}
      showValues={false}
      branchTabs
    />
  );
}

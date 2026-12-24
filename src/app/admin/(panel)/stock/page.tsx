import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getStockSheet, parseStockFilters } from "@/lib/stock-sheet";
import { getDiscountPercent } from "@/lib/pricing";
import { StockSheetView } from "@/components/stock-sheet-view";

export const metadata: Metadata = { title: "Stock sheet" };

export default async function AdminStockPage({ searchParams }: PageProps<"/admin/stock">) {
  await requireRole("MASTER_ADMIN", "CATALOG_ADMIN");
  const sp = await searchParams;
  const filters = parseStockFilters(sp, null); // all branches by default
  const [sheet, percent] = await Promise.all([getStockSheet(filters), getDiscountPercent()]);

  return (
    <StockSheetView
      basePath="/admin/stock"
      filters={filters}
      sheet={sheet}
      editableBranchId={filters.branchId}
      ownBranchId={null}
      showValues={false}
      admin
      percent={percent}
      startEditing={sp.edit === "1" && Boolean(filters.branchId)}
    />
  );
}

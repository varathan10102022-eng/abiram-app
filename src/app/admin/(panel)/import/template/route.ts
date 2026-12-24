import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { templateHeaders } from "@/lib/product-import";

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Blank import sheet with the real branch names, plus two example rows. */
export async function GET() {
  const user = await getCurrentUser();
  if (user?.role !== "MASTER_ADMIN" && user?.role !== "CATALOG_ADMIN") return new Response("Not allowed.", { status: 403 });

  const branches = await db.branch.findMany({ where: { opened: true }, orderBy: { createdAt: "asc" }, select: { name: true } });
  const qty = (...n: number[]) => branches.map((_, i) => n[i] ?? 0);
  const rows: (string | number)[][] = [
    templateHeaders(branches),
    ["Sofas", "Example 3 seater sofa", "Blue", 52000, 45000, "3-seater", "210 x 90 x 85 cm", "Teak frame, fabric", "Delete these example rows", "Yes", 15, ...qty(2, 0), "sofa-blue.jpg"],
    ["Sofas", "Example 3 seater sofa", "Grey", "", 45000, "", "", "", "", "", "", ...qty(1, 3), "sofa-grey.jpg"],
  ];
  const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="product-import-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}

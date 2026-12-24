import { getCurrentUser } from "@/lib/auth";
import { getPurchases, parsePurchaseFilters, STATUS_LABEL, ymd } from "@/lib/purchases";

/** CSV of the bills shown on the Purchase bills page (accountant and master admin). Opens in Excel / Google Sheets. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ACCOUNTANT" && user.role !== "MASTER_ADMIN")) return new Response("Not allowed.", { status: 403 });
  const f = parsePurchaseFilters(Object.fromEntries(new URL(request.url).searchParams));
  const data = await getPurchases(f);

  const cell = (v: string | number) => {
    const s = String(v);
    // Quote when needed; a leading = + - @ is neutralised so spreadsheets don't run it as a formula.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const head = ["Bill date", "Vendor", "Bill no.", "For", "Pay by", "Status", "Overdue", "Amount (INR)", "Paid (INR)", "Balance (INR)", "Note", "Entered by"];
  const lines = [
    head.join(","),
    ...data.rows.map((r) =>
      [
        ymd(r.billDate), r.vendor, r.billNo, r.branch, r.dueDate ? ymd(r.dueDate) : "", STATUS_LABEL[r.status], r.overdue ? "Yes" : "",
        r.amount, r.paid, r.balance, r.note, r.by,
      ].map(cell).join(","),
    ),
    ["", "", "", "", "", "", "Total", data.billed, Math.round((data.billed - data.balance) * 100) / 100, data.balance, "", ""].map(cell).join(","),
  ];
  // The BOM makes Excel read Tamil names and the ₹ sign correctly.
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abirami-purchases-${f.month ?? "all"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

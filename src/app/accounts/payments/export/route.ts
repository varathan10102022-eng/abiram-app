import { getCurrentUser } from "@/lib/auth";
import { METHOD_LABEL } from "@/lib/payment-methods";
import { getPaymentsReport, parsePaymentFilters } from "@/lib/payments-report";

/** CSV of the payments shown on the Payments page (accountant and master admin). Opens in Excel / Google Sheets. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ACCOUNTANT" && user.role !== "MASTER_ADMIN")) return new Response("Not allowed.", { status: 403 });
  const f = parsePaymentFilters(Object.fromEntries(new URL(request.url).searchParams));
  const report = await getPaymentsReport(f);

  const ist = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", ...opts });
  const cell = (v: string | number) => {
    const s = String(v);
    // Quote when needed; a leading = + - @ is neutralised so spreadsheets don't run it as a formula.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const head = ["Date", "Time", "Receipt no.", "Invoice no.", "Customer", "Mobile", "Showroom", "Paid by", "Reference", "Note", "Received by", "Amount (INR)", "Sale cancelled"];
  const lines = [
    head.join(","),
    ...report.rows.map((r) =>
      [
        ist(r.at, { year: "numeric", month: "2-digit", day: "2-digit" }),
        ist(r.at, { hour: "2-digit", minute: "2-digit", hour12: false }),
        r.receiptNo, r.invoiceNo, r.customer, r.mobile, r.branch, METHOD_LABEL[r.method], r.reference, r.note, r.by, r.amount,
        r.cancelled ? "Yes" : "",
      ]
        .map(cell)
        .join(","),
    ),
    ["", "", "", "", "", "", "", "", "", "", "Total", report.total, ""].map(cell).join(","),
  ];
  // The BOM makes Excel read Tamil names and the ₹ sign correctly.
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abirami-payments-${f.month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

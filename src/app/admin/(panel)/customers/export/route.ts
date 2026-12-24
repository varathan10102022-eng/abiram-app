import { getCurrentUser } from "@/lib/auth";
import { listCustomers } from "@/lib/customers";

/** CSV of customers (master admin only). Opens straight in Excel / Google Sheets. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "MASTER_ADMIN") return new Response("Not allowed.", { status: 403 });
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 60) ?? "";
  const rows = await listCustomers(q, 100_000);

  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const cell = (v: string | number) => {
    const s = String(v);
    // Quote when needed; a leading = + - @ is neutralised so spreadsheets don't run it as a formula.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const head = ["Name", "Mobile", "Email", "Address", "City", "Quotations", "Invoices", "Website orders", "Enquiries", "Billed (INR)", "Paid (INR)", "Balance due (INR)", "First seen", "Last activity"];
  const lines = [
    head.join(","),
    ...rows.map((r) =>
      [r.name, r.mobile, r.email, r.address, r.city, r.quotations, r.invoices, r.websiteOrders, r.enquiries, r.billed, r.paid, r.balance, day(r.firstSeen), day(r.lastActivity)]
        .map(cell)
        .join(","),
    ),
  ];
  const name = `abirami-customers-${day(new Date())}.csv`;
  // The BOM makes Excel read Tamil names and the ₹ sign correctly.
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listCustomers } from "@/lib/customers";
import { formatDate, formatINR } from "@/lib/format";
import { telHref } from "@/lib/showrooms";
import { PageHeader, Table, Td } from "@/components/ui";
import { CustomerPasswordButton } from "./password-button";

export const metadata: Metadata = { title: "Customers" };

export default async function AdminCustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireRole("MASTER_ADMIN");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const rows = await listCustomers(q, 500);
  const exportHref = `/admin/customers/export${q ? `?q=${encodeURIComponent(q)}` : ""}`;
  const owed = rows.reduce((s, r) => s + r.balance, 0);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${rows.length} customer${rows.length === 1 ? "" : "s"}${q ? ` matching “${q}”` : ""}${owed > 0 ? ` · ${formatINR(owed)} still to collect` : ""}`}
        actions={
          <a href={exportHref} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            ⬇ Export CSV
          </a>
        }
      />
      <form method="get" action="/admin/customers" className="mb-5 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, mobile, town or address" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <button className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">Search</button>
      </form>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No customers found.</p>
      ) : (
        <Table head={["Customer", "Mobile", "Address", "Website account", "Quotations", "Invoices", "Billed", "Paid", "Balance", "Last activity"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="font-medium">{r.name}</Td>
              <Td><a href={telHref(r.mobile)} className="hover:text-brand">{r.mobile}</a></Td>
              <Td className="max-w-xs text-muted">{[r.address, r.area, r.city].filter(Boolean).join(", ") || "—"}</Td>
              <Td>
                {r.account ? (
                  <CustomerPasswordButton userId={r.account.userId} name={r.name} hasPassword={r.account.hasPassword} />
                ) : (
                  <span className="text-muted">—</span>
                )}
              </Td>
              <Td className="tabular-nums">{r.quotations}</Td>
              <Td className="tabular-nums">{r.invoices}</Td>
              <Td className="tabular-nums">{formatINR(r.billed)}</Td>
              <Td className="tabular-nums">{formatINR(r.paid)}</Td>
              <Td className={`tabular-nums ${r.balance > 0 ? "font-semibold text-amber-800" : ""}`}>{formatINR(r.balance)}</Td>
              <Td>{formatDate(r.lastActivity)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

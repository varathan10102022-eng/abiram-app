import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { getVendors } from "@/lib/purchases";
import { PageHeader } from "@/components/ui";
import { VendorForm } from "../purchases/forms";

export const metadata: Metadata = { title: "Vendors" };

/** Everyone the shop buys from, with what's owed to each. Open a vendor to pay them. */
export default async function VendorsPage() {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const vendors = await getVendors();
  const owed = vendors.reduce((s, v) => s + v.balance, 0);
  const sorted = [...vendors].sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Vendors"
        subtitle={`${vendors.length} vendor${vendors.length === 1 ? "" : "s"} · ${formatINR(owed)} owed`}
        actions={
          <Link href="/accounts/purchases" className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
            Purchase bills
          </Link>
        }
      />

      <details className="mb-5 rounded-xl border border-border bg-surface p-4" open={vendors.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">+ Add a vendor</summary>
        <div className="mt-4"><VendorForm /></div>
      </details>

      {sorted.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No vendors yet. Add one above, or type a new vendor while adding a bill.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((v) => (
            <li key={v.id}>
              <Link href={`/accounts/vendors/${v.id}`} className="block h-full rounded-xl border border-border bg-surface p-4 hover:border-brand">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{v.name}</p>
                  {v.phone && <p className="text-xs text-muted">{v.phone}</p>}
                </div>
                <p className={`mt-2 text-lg font-semibold tabular-nums ${v.balance > 0 ? "" : "text-green-700"}`}>
                  {v.balance > 0 ? `${formatINR(v.balance)} owed` : "All paid"}
                </p>
                <p className="text-xs text-muted">
                  {v.bills} bill{v.bills === 1 ? "" : "s"}{v.open > 0 && ` · ${v.open} open`} · billed {formatINR(v.billed)}
                </p>
                {v.overdue > 0 && <p className="mt-1 text-xs font-medium text-red-700">{formatINR(v.overdue)} overdue</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

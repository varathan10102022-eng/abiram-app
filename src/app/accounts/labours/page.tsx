import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";

export const metadata: Metadata = { title: "Labours" };

/** Accountant: the contract labourers the production supervisor keeps — view only. Their weekly allowance is paid from Allowance. */
export default async function AccountsLaboursPage() {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const labours = await db.labour.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  const working = labours.filter((l) => l.active);
  const weekly = working.reduce((n, l) => n + l.weeklyAllowance, 0);

  return (
    <>
      <h1 className="text-2xl font-semibold">Labours</h1>
      <p className="mb-4 text-sm text-muted">Kept by the production supervisor (view only). Pay their weekly allowance under Allowance on Saturday.</p>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Working</p>
          <p className="text-2xl font-semibold tabular-nums">{working.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Allowance a week</p>
          <p className="text-2xl font-semibold tabular-nums">{formatINR(weekly)}</p>
        </div>
      </div>

      {labours.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No labours yet. The production supervisor adds them.</p>
      ) : (
        <ul className="space-y-3">
          {labours.map((l) => (
            <li key={l.id} className={`flex items-start justify-between gap-3 rounded-xl border border-border bg-surface p-4 ${l.active ? "" : "opacity-70"}`}>
              <div className="min-w-0">
                <p className="font-semibold">{l.name}</p>
                <p className="text-sm text-muted">{l.phone ?? "No phone"}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-lg font-bold tabular-nums">{formatINR(l.weeklyAllowance)}</p>
                <p className="text-xs text-muted">a week</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${l.active ? "bg-green-100 text-green-800" : "bg-stone-200 text-stone-700"}`}>
                  {l.active ? "Working" : "Stopped"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

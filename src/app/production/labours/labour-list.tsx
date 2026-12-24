import Link from "next/link";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { currentMonth, getStatements, monthLabel } from "@/lib/labour-ledger";
import { LabourForm, WorkingButton } from "./labour-form";

/** The contract labourers with this month's money. Production's Labours page and the master admin's Staff → Labour tab. */
export async function LabourList() {
  const labours = await db.labour.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], include: { createdBy: { select: { name: true } } } });
  const month = currentMonth();
  const statements = await getStatements(labours.map((l) => l.id), month);
  const working = labours.filter((l) => l.active);
  const weekly = working.reduce((n, l) => n + l.weeklyAllowance, 0);

  return (
    <>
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

      <details className="mb-5 rounded-xl border border-border bg-surface" open={labours.length === 0}>
        <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ Add labour</summary>
        <div className="border-t border-border p-4">
          <LabourForm />
        </div>
      </details>

      {labours.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No labours yet. Add the first one above.</p>
      ) : (
        <ul className="space-y-3">
          {labours.map((l) => (
            <li key={l.id} className={`rounded-xl border border-border bg-surface ${l.active ? "" : "opacity-70"}`}>
              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <Link href={`/production/labours/${l.id}`} className="font-semibold text-brand hover:underline">{l.name}</Link>
                  <p className="text-sm text-muted">{l.phone ?? "No phone"}</p>
                  <p className="text-xs text-muted">Added by {l.createdBy.name}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold tabular-nums">{formatINR(l.weeklyAllowance)}</p>
                  <p className="text-xs text-muted">a week</p>
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${l.active ? "bg-green-100 text-green-800" : "bg-stone-200 text-stone-700"}`}>
                    {l.active ? "Working" : "Stopped"}
                  </span>
                </div>
              </div>
              {(() => {
                const s = statements.get(l.id)!;
                const any = s.earned > 0 || s.advances > 0 || s.carryIn > 0;
                return (
                  <Link href={`/production/labours/${l.id}`} className="block border-t border-border bg-background/60 px-4 py-2.5 hover:bg-brand-soft/40">
                    <p className="mb-1 text-xs text-muted">{monthLabel(month)} · tap for advances and work</p>
                    {any ? (
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span>Earned <b className="tabular-nums">{formatINR(s.earned)}</b></span>
                        <span>Advance <b className="tabular-nums text-red-700">{formatINR(s.advances + s.carryIn)}</b></span>
                        <span>{s.carryOut > 0 ? "To recover" : "To pay"} <b className={`tabular-nums ${s.carryOut > 0 ? "text-amber-800" : "text-emerald-700"}`}>{formatINR(s.carryOut > 0 ? s.carryOut : s.remaining)}</b></span>
                      </div>
                    ) : (
                      <p className="text-sm text-muted">No work or advance entered yet.</p>
                    )}
                  </Link>
                );
              })()}
              <details className="border-t border-border">
                <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-brand">Edit</summary>
                <div className="space-y-3 border-t border-border p-4">
                  <LabourForm labour={{ id: l.id, name: l.name, phone: l.phone ?? "", weeklyAllowance: l.weeklyAllowance }} />
                  <WorkingButton id={l.id} name={l.name} working={l.active} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

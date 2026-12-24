import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { istDate } from "@/lib/attendance";
import { currentMonth, getLabourMonth, isMonth, monthLabel, shiftMonth } from "@/lib/labour-ledger";
import { AdvanceForm, DeleteEntry, WorkForm } from "./forms";

export const metadata: Metadata = { title: "Labour" };

const dayLabel = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

/** One labourer: this month's statement (piece-rate earnings minus advances), the advances and the work done. */
export default async function LabourPage({ params, searchParams }: PageProps<"/production/labours/[id]">) {
  await connection();
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const now = currentMonth();
  const month = isMonth(sp.month) && sp.month <= now ? sp.month : now;
  const data = await getLabourMonth(id, month);
  if (!data) notFound();
  const { labour: l, statement: s, advances, work } = data;
  const today = istDate();
  const here = (m: string) => `/production/labours/${id}${m === now ? "" : `?month=${m}`}`;

  return (
    <>
      <Link href={user.role === "MASTER_ADMIN" ? "/admin/staff?tab=labour" : "/production/labours"} className="text-sm text-brand hover:underline">← Labours</Link>
      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-tight">{l.name}</h1>
          <p className="text-sm text-muted">{l.phone ?? "No phone"}{l.active ? "" : " · Stopped working"}</p>
        </div>
        <p className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand">{formatINR(l.weeklyAllowance)} a week</p>
      </div>

      <nav className="my-4 flex items-center justify-between gap-2 text-sm" aria-label="Month">
        <Link href={here(shiftMonth(month, -1))} scroll={false} className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-brand-soft">← Earlier</Link>
        <span className="font-semibold">{monthLabel(month)}</span>
        {month < now ? (
          <Link href={here(shiftMonth(month, 1))} scroll={false} className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-brand-soft">Later →</Link>
        ) : (
          <span className="w-[4.5rem]" />
        )}
      </nav>

      {/* The statement: piece-rate earnings, less the advance, leaves what is still to pay. */}
      <section className="mb-6 rounded-2xl border-2 border-brand bg-surface p-4">
        <dl className="space-y-2 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Earned from piece rates</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatINR(s.earned)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Advance taken this month</dt>
            <dd className="font-semibold tabular-nums text-red-700">{s.advances > 0 ? `− ${formatINR(s.advances)}` : formatINR(0)}</dd>
          </div>
          {s.carryIn > 0 && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">Advance still to recover from earlier months</dt>
              <dd className="font-semibold tabular-nums text-red-700">− {formatINR(s.carryIn)}</dd>
            </div>
          )}
        </dl>
        <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <span className="font-medium">Remaining to pay</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-700">{formatINR(s.remaining)}</span>
        </div>
        {s.carryOut > 0 && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            He has taken {formatINR(s.carryOut)} more in advance than he earned. It carries into next month.
          </p>
        )}
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-base font-semibold">Advances</h2>
        <details className="mb-3 rounded-xl border border-border bg-surface" open={advances.length === 0}>
          <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ Add advance</summary>
          <div className="border-t border-border p-4">
            <AdvanceForm labourId={l.id} today={today} />
          </div>
        </details>
        {advances.length === 0 ? (
          <p className="text-sm text-muted">No advances in {monthLabel(month)}.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {advances.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-14 shrink-0 text-sm text-muted">{dayLabel(a.date)}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{a.note ?? "Advance"}</span>
                <span className="font-semibold tabular-nums">{formatINR(a.amount)}</span>
                <DeleteEntry kind="advance" id={a.id} label={`the ${formatINR(a.amount)} advance on ${dayLabel(a.date)}`} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-base font-semibold">Work done</h2>
        <details className="mb-3 rounded-xl border border-border bg-surface" open={work.length === 0}>
          <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ Add work done</summary>
          <div className="border-t border-border p-4">
            <WorkForm labourId={l.id} today={today} />
          </div>
        </details>
        {work.length === 0 ? (
          <p className="text-sm text-muted">No work entered for {monthLabel(month)}.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {work.map((w) => (
              <li key={w.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-14 shrink-0 text-sm text-muted">{dayLabel(w.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{w.description}</span>
                  <span className="block text-xs text-muted">{w.pieces} × {formatINR(w.rate)}{w.note ? ` · ${w.note}` : ""}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatINR(w.amount)}</span>
                <DeleteEntry kind="work" id={w.id} label={`${w.pieces} × ${w.description} on ${dayLabel(w.date)}`} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

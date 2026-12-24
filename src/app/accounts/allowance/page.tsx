import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { formatINR } from "@/lib/format";
import { addDays, getAllowanceWeek, parseWeek, weekStartOf } from "@/lib/allowance";
import { ROLE_LABEL, type RoleName } from "@/lib/roles";
import { PageHeader } from "@/components/ui";
import { PayButton, UndoButton } from "./pay-button";

export const metadata: Metadata = { title: "Weekly allowance" };

const short = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const when = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const LETTERS = ["S", "M", "T", "W", "T", "F", "S"]; // Sunday first

/**
 * Accountant: the weekly allowance to hand out on Saturday — per person, the days present in the week
 * (Sunday to Saturday) times their per-day amount — with a Mark paid button and past weeks.
 */
export default async function AllowancePage({ searchParams }: PageProps<"/accounts/allowance">) {
  await connection();
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const weekStart = parseWeek(await searchParams);
  const d = await getAllowanceWeek(weekStart);
  const currentWeek = weekStartOf(d.today);
  const saturdayToday = d.isThisWeek && d.today === d.weekEnd;

  return (
    <>
      <PageHeader title="Weekly allowance" subtitle="Paid every Saturday: the per-day amount × the days each person was present that week (Sunday to Saturday)." />

      <nav className="mb-4 flex items-center justify-between gap-2 text-sm" aria-label="Week">
        <Link href={`/accounts/allowance?week=${addDays(weekStart, -7)}`} scroll={false} className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-brand-soft">
          ← Earlier
        </Link>
        <p className="text-center">
          <span className="font-semibold">
            {short(d.weekStart)} – {short(d.weekEnd)}
          </span>
          <span className="block text-xs text-muted">{d.isThisWeek ? "This week" : "Past week"} · Saturday {short(d.weekEnd)}</span>
        </p>
        {weekStart < currentWeek ? (
          <Link href={`/accounts/allowance?week=${addDays(weekStart, 7)}`} scroll={false} className="rounded-lg border border-border bg-surface px-3 py-1.5 hover:bg-brand-soft">
            Later →
          </Link>
        ) : (
          <span className="w-[4.5rem]" />
        )}
      </nav>

      {saturdayToday && d.toPay > 0 && (
        <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">It&apos;s Saturday — pay this week&apos;s allowance below.</p>
      )}
      {d.isThisWeek && !d.payable && (
        <p className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          The week isn&apos;t over: these are the days so far. It can be paid from Saturday {short(d.weekEnd)}.
        </p>
      )}

      <div className="mb-5 grid grid-cols-2 gap-2">
        <div className="rounded-xl border-2 border-brand bg-surface p-3">
          <p className="text-xs text-muted">To pay</p>
          <p className="text-2xl font-bold tabular-nums text-brand">{formatINR(d.toPay)}</p>
          <p className="text-xs text-muted">{people(d.rows.filter((r) => !r.paid && r.amount > 0).length + d.labours.filter((r) => !r.paid).length)}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs text-muted">Paid</p>
          <p className="text-2xl font-semibold tabular-nums text-emerald-700">{formatINR(d.paid)}</p>
          <p className="text-xs text-muted">{people(d.rows.filter((r) => r.paid).length + d.labours.filter((r) => r.paid).length)}</p>
        </div>
      </div>

      {d.rows.length === 0 && d.labours.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">
          Nobody has a weekly allowance yet. The master admin sets it per person under Staff (₹ per day present).
        </p>
      ) : (
        <ul className="space-y-2">
          {d.rows.map((r) => (
            <li key={r.userId} className={`rounded-xl border bg-surface p-3 ${r.paid ? "border-border opacity-80" : "border-border"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.name}</p>
                  <p className="truncate text-xs text-muted">
                    {ROLE_LABEL[r.role as RoleName] ?? r.role}
                    {r.branch && ` · ${r.branch}`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold tabular-nums">{formatINR(r.amount)}</p>
                  <p className="text-xs text-muted">
                    {r.days} day{r.days === 1 ? "" : "s"} × {formatINR(r.perDay)}
                  </p>
                </div>
              </div>
              {/* S M T W T F S — the days they were present are filled in. */}
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex gap-1" aria-label="Days present">
                  {LETTERS.map((l, i) => {
                    const day = addDays(d.weekStart, i);
                    const on = r.presentDates.includes(day);
                    return (
                      <span
                        key={day}
                        title={short(day)}
                        className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-medium ${on ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-400"}`}
                      >
                        {l}
                      </span>
                    );
                  })}
                </div>
                {r.paid ? (
                  <div className="text-right text-xs">
                    <p className="font-medium text-emerald-700">✓ Paid {when(r.paid.at)}</p>
                    <UndoButton userId={r.userId} weekStart={d.weekStart} name={r.name} />
                  </div>
                ) : r.amount > 0 ? (
                  <PayButton userId={r.userId} weekStart={d.weekStart} name={r.name} amount={formatINR(r.amount)} canPay={d.payable} />
                ) : (
                  <span className="text-xs text-muted">No days present</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {d.labours.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-base font-semibold">Contract labour</h2>
          <p className="mb-2 text-xs text-muted">A fixed amount for the week. The production supervisor keeps the list (see Labours).</p>
          <ul className="space-y-2">
            {d.labours.map((l) => (
              <li key={l.labourId} className={`flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 ${l.paid ? "opacity-80" : ""}`}>
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.name}</p>
                  <p className="text-xs text-muted">{l.phone ?? "Contract labour"}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-bold tabular-nums">{formatINR(l.amount)}</p>
                  {l.paid ? (
                    <div className="text-xs">
                      <p className="font-medium text-emerald-700">✓ Paid {when(l.paid.at)}</p>
                      <UndoButton userId={l.labourId} weekStart={d.weekStart} name={l.name} labour />
                    </div>
                  ) : (
                    <div className="mt-1">
                      <PayButton userId={l.labourId} weekStart={d.weekStart} name={l.name} amount={formatINR(l.amount)} canPay={d.payable} labour />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {d.notApplicable > 0 && (
        <p className="mt-4 text-xs text-muted">
          {d.notApplicable} other staff member{d.notApplicable === 1 ? " has" : "s have"} no weekly allowance (not applicable).
        </p>
      )}
    </>
  );
}

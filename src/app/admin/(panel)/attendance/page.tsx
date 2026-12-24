import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getAttendanceSheet, humanDistance, istDate, istHHMM, leftEarly, mapLink, timingLabel, workedLabel, workedMinutes } from "@/lib/attendance";
import { ROLE_LABEL } from "@/lib/roles";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Attendance" };

const shiftMonth = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const monthLabel = (key: string) => new Date(`${key}-15T12:00:00+05:30`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const hm = (mins: number) => `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} m`;

/** Opens Google Maps at the spot where the phone was when marking. */
function MapLink({ lat, lng }: { lat: number; lng: number }) {
  return (
    <a href={mapLink(lat, lng)} target="_blank" rel="noopener noreferrer" className="block text-xs font-medium text-brand hover:underline">
      📍 See on map
    </a>
  );
}

/** Master admin: who is in today, and each staff member's month — days, late marks, hours — with the daily log. */
export default async function AdminAttendancePage({ searchParams }: PageProps<"/admin/attendance">) {
  await requireRole("MASTER_ADMIN");
  const sp = await searchParams;
  const today = istDate();
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const branchId = typeof sp.branch === "string" && sp.branch ? sp.branch : undefined;
  const { branches, staff, days } = await getAttendanceSheet(month, branchId);

  const href = (m: string, b = branchId) => {
    const p = new URLSearchParams();
    if (m !== today.slice(0, 7)) p.set("month", m);
    if (b) p.set("branch", b);
    const s = p.toString();
    return `/admin/attendance${s ? `?${s}` : ""}`;
  };
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const noLocation = branches.filter((b) => b.latitude === null && (!branchId || b.id === branchId));
  const todayRows = new Map(days.filter((d) => d.date === today).map((d) => [d.userId, d]));
  const summary = staff.map((u) => {
    const mine = days.filter((d) => d.userId === u.id);
    return {
      ...u,
      days: mine.length,
      late: mine.filter((d) => d.late).length,
      early: mine.filter((d) => leftEarly(d.checkOutAt, u.workEnd)).length,
      mins: mine.reduce((n, d) => n + workedMinutes(d.checkInAt, d.checkOutAt), 0),
    };
  });
  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-1.5 text-sm ${active ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`;

  return (
    <>
      <PageHeader title="Attendance" subtitle="Staff mark present and leaving at their showroom; the phone's location is checked and saved each time." />

      {noLocation.length > 0 && (
        <p className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Location not set for {noLocation.map((b) => b.name).join(", ")} — staff there can&apos;t mark attendance.{" "}
          <Link href="/admin/showrooms" className="font-medium underline">Set it in Showrooms</Link>.
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href={href(month, undefined)} className={chip(!branchId)}>All showrooms</Link>
        {branches.map((b) => (
          <Link key={b.id} href={href(month, b.id)} className={chip(b.id === branchId)}>{b.name}</Link>
        ))}
      </div>

      {month === today.slice(0, 7) && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">Today · {dayLabel(today)}</h2>
          {staff.length === 0 ? (
            <p className="text-sm text-muted">No active staff.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {staff.map((u) => {
                const d = todayRows.get(u.id);
                return (
                  <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.name}</p>
                      <p className="text-xs text-muted">{ROLE_LABEL[u.role]} · {u.branchId ? branchName.get(u.branchId) : "No showroom"}</p>
                      {(u.workStart || u.workEnd) && <p className="text-xs text-brand">🕘 {timingLabel(u.workStart, u.workEnd)}</p>}
                    </div>
                    {d ? (
                      <div className="text-right text-sm">
                        <p className="tabular-nums">
                          {istHHMM(d.checkInAt)} – {d.checkOutAt ? istHHMM(d.checkOutAt) : "…"}
                        </p>
                        <p className={`text-xs font-medium ${d.late || leftEarly(d.checkOutAt, u.workEnd) ? "text-red-700" : "text-emerald-700"}`}>
                          {[d.late && "Late", leftEarly(d.checkOutAt, u.workEnd) && "Left early"].filter(Boolean).join(" · ") || (d.checkOutAt ? "Left" : "Present")}
                        </p>
                      </div>
                    ) : (
                      <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">Not marked</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{monthLabel(month)}</h2>
          <div className="flex gap-2 text-sm">
            <Link href={href(shiftMonth(month, -1))} className="rounded-lg border border-border px-3 py-1.5 hover:bg-brand-soft">← Previous</Link>
            {month < today.slice(0, 7) && (
              <Link href={href(shiftMonth(month, 1))} className="rounded-lg border border-border px-3 py-1.5 hover:bg-brand-soft">Next →</Link>
            )}
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-brand-soft text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2">Staff</th>
                <th className="px-4 py-2">Showroom</th>
                <th className="px-4 py-2 text-right">Days present</th>
                <th className="px-4 py-2 text-right">Late</th>
                <th className="px-4 py-2 text-right">Left early</th>
                <th className="px-4 py-2 text-right">Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {summary.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-2 font-medium">
                    {u.name}
                    <span className="block text-xs font-normal text-muted">{ROLE_LABEL[u.role]}</span>
                    {(u.workStart || u.workEnd) && <span className="block text-xs font-normal text-brand">🕘 {timingLabel(u.workStart, u.workEnd)}</span>}
                  </td>
                  <td className="px-4 py-2 text-muted">{u.branchId ? branchName.get(u.branchId) : "—"}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{u.days}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${u.late ? "text-red-700" : ""}`}>{u.late}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${u.early ? "text-red-700" : ""}`}>{u.early}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{hm(u.mins)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Daily log</h2>
        {days.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No attendance marked in {monthLabel(month)}.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="bg-brand-soft text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Staff</th>
                  <th className="px-4 py-2">In</th>
                  <th className="px-4 py-2">Out</th>
                  <th className="px-4 py-2 text-right">Hours</th>
                  <th className="px-4 py-2 text-right" title="Distance from the showroom when marking (phone accuracy)">Distance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {days.map((d) => (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap px-4 py-2">{dayLabel(d.date)}</td>
                    <td className="px-4 py-2">
                      {d.user.name}
                      <span className="block text-xs text-muted">
                        {ROLE_LABEL[d.user.role]}
                        {!branchId && <> · {d.branch.name}</>}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                      {istHHMM(d.checkInAt)}
                      {d.late && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Late</span>}
                      <MapLink lat={d.checkInLat} lng={d.checkInLng} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                      {d.checkOutAt ? istHHMM(d.checkOutAt) : "—"}
                      {leftEarly(d.checkOutAt, d.user.workEnd) && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Early</span>}
                      {d.checkOutLat !== null && d.checkOutLng !== null && <MapLink lat={d.checkOutLat} lng={d.checkOutLng} />}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{workedLabel(d.checkInAt, d.checkOutAt) || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right text-xs text-muted tabular-nums">
                      {humanDistance(d.checkInDistance)} <span className="opacity-70">(±{d.checkInAccuracy} m)</span>
                      {d.checkOutDistance !== null && <> · {humanDistance(d.checkOutDistance)}</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

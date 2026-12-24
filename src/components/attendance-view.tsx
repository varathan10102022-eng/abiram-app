import { db } from "@/lib/db";
import { getMyAttendance, istDate, istHHMM, leftEarly, timingLabel, workedLabel, workedMinutes } from "@/lib/attendance";
import { PageHeader } from "@/components/ui";
import { MarkButton } from "@/app/seller/attendance/mark-button";

const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const time12 = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

/** Marks present / leaving at the showroom (checked by phone location) and shows the month. All staff except the master admin. */
export async function AttendanceView({ user }: { user: { id: string; branchId: string | null } }) {
  const today = istDate();
  const month = today.slice(0, 7);
  const [days, me, branch] = await Promise.all([
    getMyAttendance(user.id, month),
    db.user.findUnique({ where: { id: user.id }, select: { workStart: true, workEnd: true } }),
    user.branchId ? db.branch.findUnique({ where: { id: user.branchId }, select: { name: true, workStart: true, latitude: true } }) : null,
  ]);
  const todayRow = days.find((d) => d.date === today);
  const timing = timingLabel(me?.workStart || branch?.workStart, me?.workEnd);
  const earlyDays = days.filter((d) => leftEarly(d.checkOutAt, me?.workEnd)).length;
  const totalMins = days.reduce((n, d) => n + workedMinutes(d.checkInAt, d.checkOutAt), 0);
  const lateDays = days.filter((d) => d.late).length;
  const monthName = new Date(`${month}-15T12:00:00+05:30`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Attendance"
        subtitle={`${branch?.name ?? "Your showroom"}${timing ? ` · your hours ${timing}` : ""} · mark at the showroom; your phone's location is checked.`}
      />

      <section className="mb-8 rounded-2xl border border-border bg-surface p-5">
        <p className="text-sm text-muted">{dayLabel(today)}</p>
        {!branch?.latitude && (
          <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            The showroom&apos;s location isn&apos;t set yet, so attendance can&apos;t be marked. Ask the master admin to set it.
          </p>
        )}
        {!todayRow ? (
          <div className="mt-3 space-y-3">
            <p className="text-lg font-semibold">Not marked yet today</p>
            <MarkButton kind="in" label="📍 Mark present" />
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                <p className="text-xs text-emerald-800">In</p>
                <p className="text-xl font-semibold text-emerald-900">{time12(todayRow.checkInAt)}</p>
                {todayRow.late && <p className="text-xs font-medium text-red-700">Late</p>}
              </div>
              <div className="rounded-xl bg-brand-soft p-3">
                <p className="text-xs text-muted">Out</p>
                <p className="text-xl font-semibold">{todayRow.checkOutAt ? time12(todayRow.checkOutAt) : "—"}</p>
                {todayRow.checkOutAt && <p className="text-xs text-muted">{workedLabel(todayRow.checkInAt, todayRow.checkOutAt)}</p>}
                {leftEarly(todayRow.checkOutAt, me?.workEnd) && <p className="text-xs font-medium text-red-700">Left early</p>}
              </div>
            </div>
            <MarkButton kind="out" label={todayRow.checkOutAt ? "Update leaving time" : "🏁 Mark leaving"} primary={!todayRow.checkOutAt} />
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold">{monthName}</h2>
          <p className="text-sm text-muted">
            {days.length} day{days.length === 1 ? "" : "s"} · {Math.floor(totalMins / 60)} h {totalMins % 60} m
            {lateDays ? ` · ${lateDays} late` : ""}
            {earlyDays ? ` · ${earlyDays} left early` : ""}
          </p>
        </div>
        {days.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No attendance this month yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {days.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="font-medium">{dayLabel(d.date)}</span>
                <span className="tabular-nums text-muted">
                  {istHHMM(d.checkInAt)} – {d.checkOutAt ? istHHMM(d.checkOutAt) : "…"}
                  {d.late && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Late</span>}
                  {leftEarly(d.checkOutAt, me?.workEnd) && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Early</span>}
                </span>
                <span className="w-20 text-right tabular-nums">{workedLabel(d.checkInAt, d.checkOutAt) || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

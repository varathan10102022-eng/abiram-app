import "server-only";
import { db } from "./db";
import { istDate } from "./attendance";

/**
 * Weekly allowance: staff with a per-day amount get it for every day they were present in the week
 * (Sunday to Saturday — Saturday is the payday), e.g. ₹100 × 7 days present = ₹700.
 * Weeks are named by their Sunday, "2026-12-13".
 */
const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const asMs = (s: string) => new Date(`${s}T00:00:00Z`).getTime();

export const addDays = (s: string, n: number) => ymd(asMs(s) + n * DAY);
/** The Sunday that starts the week containing this date. */
export const weekStartOf = (s: string) => ymd(asMs(s) - new Date(`${s}T00:00:00Z`).getUTCDay() * DAY);
export const isSunday = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).getUTCDay() === 0;

/** ?week=2026-12-06 (any date; snaps to its Sunday). No later than this week. Default: this week. */
export function parseWeek(sp: Record<string, string | string[] | undefined>) {
  const thisWeek = weekStartOf(istDate());
  const asked = typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? weekStartOf(sp.week) : thisWeek;
  return asked > thisWeek ? thisWeek : asked;
}

export type AllowanceRow = {
  userId: string;
  name: string;
  role: string;
  branch: string | null;
  perDay: number;
  days: number;
  presentDates: string[];
  amount: number;
  paid: { at: Date; by: string } | null;
};

export type LabourRow = { labourId: string; name: string; phone: string | null; amount: number; paid: { at: Date; by: string } | null };

/** Everyone with a weekly allowance for one week: days present, the amount, and whether it is paid yet. */
export async function getAllowanceWeek(weekStart: string) {
  const weekEnd = addDays(weekStart, 6);
  const today = istDate();
  const [staff, payouts, notApplicable, labourList, labourPayouts] = await Promise.all([
    db.user.findMany({
      where: { role: { not: "CUSTOMER" }, status: "ACTIVE", dailyAllowance: { gt: 0 } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, dailyAllowance: true, branch: { select: { name: true } } },
    }),
    db.allowancePayout.findMany({ where: { weekStart }, include: { user: { select: { name: true, role: true, branch: { select: { name: true } } } }, paidBy: { select: { name: true } } } }),
    db.user.count({ where: { role: { not: "CUSTOMER" }, status: "ACTIVE", OR: [{ dailyAllowance: null }, { dailyAllowance: { lte: 0 } }] } }),
    // Contract labour: a fixed amount for the week (kept by the production supervisor).
    db.labour.findMany({ where: { weeklyAllowance: { gt: 0 } }, orderBy: { name: "asc" } }),
    db.labourPayout.findMany({ where: { weekStart }, include: { paidBy: { select: { name: true } } } }),
  ]);
  const ids = [...new Set([...staff.map((u) => u.id), ...payouts.map((p) => p.userId)])];
  const attendance = await db.attendance.findMany({
    where: { userId: { in: ids }, date: { gte: weekStart, lte: weekEnd } },
    select: { userId: true, date: true },
    orderBy: { date: "asc" },
  });
  const dates = new Map<string, string[]>();
  for (const a of attendance) dates.set(a.userId, [...(dates.get(a.userId) ?? []), a.date]);
  const paidBy = new Map(payouts.map((p) => [p.userId, p]));

  const rows: AllowanceRow[] = staff.map((u) => {
    const mine = dates.get(u.id) ?? [];
    const p = paidBy.get(u.id);
    // Once paid, show what was paid (even if the amount or attendance changed later).
    return {
      userId: u.id, name: u.name, role: u.role, branch: u.branch?.name ?? null,
      perDay: p?.perDay ?? u.dailyAllowance!,
      days: p?.days ?? mine.length,
      presentDates: mine,
      amount: p?.amount ?? mine.length * u.dailyAllowance!,
      paid: p ? { at: p.paidAt, by: p.paidBy.name } : null,
    };
  });
  // Someone paid that week who has since lost their allowance still shows, as paid.
  for (const p of payouts) {
    if (rows.some((r) => r.userId === p.userId)) continue;
    rows.push({ userId: p.userId, name: p.user.name, role: p.user.role, branch: p.user.branch?.name ?? null, perDay: p.perDay, days: p.days, presentDates: dates.get(p.userId) ?? [], amount: p.amount, paid: { at: p.paidAt, by: p.paidBy.name } });
  }
  rows.sort((a, b) => Number(Boolean(a.paid)) - Number(Boolean(b.paid)) || a.name.localeCompare(b.name));

  // A labourer counts for a week if they had started by its Saturday and hadn't stopped before its Sunday (or were paid for it).
  const paidLabour = new Map(labourPayouts.map((p) => [p.labourId, p]));
  const labours: LabourRow[] = labourList
    .filter((l) => paidLabour.has(l.id) || (istDate(l.createdAt) <= weekEnd && (!l.endedAt || istDate(l.endedAt) >= weekStart)))
    .map((l) => {
      const p = paidLabour.get(l.id);
      return { labourId: l.id, name: l.name, phone: l.phone, amount: p?.amount ?? l.weeklyAllowance, paid: p ? { at: p.paidAt, by: p.paidBy.name } : null };
    })
    .sort((a, b) => Number(Boolean(a.paid)) - Number(Boolean(b.paid)) || a.name.localeCompare(b.name));

  const toPay = rows.filter((r) => !r.paid).reduce((n, r) => n + r.amount, 0) + labours.filter((r) => !r.paid).reduce((n, r) => n + r.amount, 0);
  const paid = rows.filter((r) => r.paid).reduce((n, r) => n + r.amount, 0) + labours.filter((r) => r.paid).reduce((n, r) => n + r.amount, 0);
  return {
    weekStart,
    weekEnd,
    today,
    rows,
    labours,
    toPay,
    paid,
    notApplicable,
    /** Saturday (the payday) has come: the week's days are complete, so it can be paid. */
    payable: today >= weekEnd,
    isThisWeek: today >= weekStart && today <= weekEnd,
  };
}

import "server-only";
import { db } from "./db";
import { istDate } from "./attendance";

/**
 * A contract labourer's month: what he earned from piece rates (the work done), what he already took as
 * advances, and what is left to pay. If advances are more than he earned, the rest carries into the next
 * month, so nothing is forgotten:
 *
 *   to recover this month = advance carried in + advances taken this month
 *   remaining to pay      = earned - to recover (not below 0)
 *   carried to next month = to recover - earned (not below 0)
 */
export type MonthStatement = {
  month: string; // "2026-12"
  earned: number;
  advances: number; // taken this month
  carryIn: number; // advance still unrecovered from earlier months
  remaining: number; // to pay him now
  carryOut: number; // advance still to recover next month
};

type Entry = { date: string; amount: number };

const monthOf = (date: string) => date.slice(0, 7);

/** The statement for one month, from every advance and work entry up to it. */
export function settle(advances: Entry[], work: Entry[], month: string): MonthStatement {
  const months = [...new Set([month, ...advances.map((a) => monthOf(a.date)), ...work.map((w) => monthOf(w.date))].filter((m) => m <= month))].sort();
  const sum = (list: Entry[], m: string) => list.filter((e) => monthOf(e.date) === m).reduce((n, e) => n + e.amount, 0);
  let carry = 0;
  for (const m of months) {
    const earned = sum(work, m);
    const adv = sum(advances, m);
    const due = carry + adv;
    if (m === month) return { month, earned, advances: adv, carryIn: carry, remaining: Math.max(0, earned - due), carryOut: Math.max(0, due - earned) };
    carry = Math.max(0, due - earned);
  }
  return { month, earned: 0, advances: 0, carryIn: 0, remaining: 0, carryOut: 0 };
}

/** This month's statement for each of these labourers. */
export async function getStatements(labourIds: string[], month: string) {
  const upTo = `${month}-31`; // dates are "YYYY-MM-DD" text, so this includes every day of the month
  const [advances, work] = await Promise.all([
    db.labourAdvance.findMany({ where: { labourId: { in: labourIds }, date: { lte: upTo } }, select: { labourId: true, date: true, amount: true } }),
    db.labourWork.findMany({ where: { labourId: { in: labourIds }, date: { lte: upTo } }, select: { labourId: true, date: true, amount: true } }),
  ]);
  const out = new Map<string, MonthStatement>();
  for (const id of labourIds) {
    out.set(id, settle(advances.filter((a) => a.labourId === id), work.filter((w) => w.labourId === id), month));
  }
  return out;
}

/** Everything for one labourer's month: the statement, plus the advances and work entries listed. */
export async function getLabourMonth(labourId: string, month: string) {
  const [labour, statements, advances, work] = await Promise.all([
    db.labour.findUnique({ where: { id: labourId } }),
    getStatements([labourId], month),
    db.labourAdvance.findMany({ where: { labourId, date: { startsWith: month } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.labourWork.findMany({ where: { labourId, date: { startsWith: month } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
  ]);
  if (!labour) return null;
  return { labour, statement: statements.get(labourId)!, advances, work };
}

export const currentMonth = () => istDate().slice(0, 7);
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export function shiftMonth(month: string, by: number) {
  const d = new Date(`${month}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}
export const monthLabel = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

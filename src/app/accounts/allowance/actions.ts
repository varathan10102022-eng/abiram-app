"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { istDate } from "@/lib/attendance";
import { addDays, isSunday } from "@/lib/allowance";

export type AllowanceResult = { ok: true } | { ok: false; error: string };

/** The accountant marks one person's week as paid. Days and amount are worked out again here and kept. */
export async function markAllowancePaid(userId: string, weekStart: string): Promise<AllowanceResult> {
  const me = await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  if (!isSunday(weekStart)) return { ok: false, error: "That isn't a week." };
  const weekEnd = addDays(weekStart, 6);
  if (istDate() < weekEnd) return { ok: false, error: "The allowance is paid from Saturday, when the week is complete." };

  const user = await db.user.findUnique({ where: { id: userId }, select: { dailyAllowance: true, role: true } });
  if (!user || user.role === "CUSTOMER" || !user.dailyAllowance) return { ok: false, error: "This person has no weekly allowance." };
  const days = await db.attendance.count({ where: { userId, date: { gte: weekStart, lte: weekEnd } } });
  if (days === 0) return { ok: false, error: "No days present that week, so nothing to pay." };

  try {
    await db.allowancePayout.create({ data: { userId, weekStart, days, perDay: user.dailyAllowance, amount: days * user.dailyAllowance, paidById: me.id } });
  } catch {
    return { ok: false, error: "Already marked paid." };
  }
  refresh();
  return { ok: true };
}

/** The accountant marks a contract labourer's week as paid (a fixed weekly amount). */
export async function markLabourPaid(labourId: string, weekStart: string): Promise<AllowanceResult> {
  const me = await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  if (!isSunday(weekStart)) return { ok: false, error: "That isn't a week." };
  const weekEnd = addDays(weekStart, 6);
  if (istDate() < weekEnd) return { ok: false, error: "The allowance is paid from Saturday, when the week is complete." };
  const labour = await db.labour.findUnique({ where: { id: labourId }, select: { weeklyAllowance: true } });
  if (!labour || labour.weeklyAllowance <= 0) return { ok: false, error: "This labourer has no weekly allowance." };
  try {
    await db.labourPayout.create({ data: { labourId, weekStart, amount: labour.weeklyAllowance, paidById: me.id } });
  } catch {
    return { ok: false, error: "Already marked paid." };
  }
  refresh();
  return { ok: true };
}

export async function undoLabourPaid(labourId: string, weekStart: string): Promise<AllowanceResult> {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  await db.labourPayout.deleteMany({ where: { labourId, weekStart } });
  refresh();
  return { ok: true };
}

/** Takes a "paid" mark back (marked by mistake). */
export async function undoAllowancePaid(userId: string, weekStart: string): Promise<AllowanceResult> {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  await db.allowancePayout.deleteMany({ where: { userId, weekStart } });
  refresh();
  return { ok: true };
}

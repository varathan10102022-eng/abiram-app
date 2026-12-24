"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidMobile } from "@/lib/roles";

const input = z.object({
  id: z.string().optional(), // empty = new labour
  name: z.string().trim().min(2, { error: "Enter the name." }).max(80),
  // Optional. Digits only; if given it must be a 10-digit mobile number.
  phone: z
    .string()
    .transform((s) => s.replace(/\D/g, "").slice(-10))
    .refine((s) => s === "" || isValidMobile(s), { error: "Enter a 10-digit mobile number, or leave it empty." }),
  weeklyAllowance: z
    .string()
    .trim()
    .refine((s) => /^\d{1,6}$/.test(s), { error: "Enter the rupees per week, e.g. 3000 (0 if none)." }),
});

export type LabourResult = { ok: true; message: string } | { ok: false; fields: Record<string, string> };

/** The production supervisor (or master admin) adds or edits a contract labourer. */
export async function saveLabour(raw: unknown): Promise<LabourResult> {
  const user = await requireRole("PRODUCTION", "MASTER_ADMIN");
  const parsed = input.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { ok: false, fields };
  }
  const d = parsed.data;
  const data = { name: d.name, phone: d.phone || null, weeklyAllowance: Number(d.weeklyAllowance) };
  if (d.id) {
    const found = await db.labour.updateMany({ where: { id: d.id }, data });
    if (found.count === 0) return { ok: false, fields: { name: "This labour no longer exists." } };
  } else {
    await db.labour.create({ data: { ...data, createdById: user.id } });
  }
  refresh();
  return { ok: true, message: d.id ? "Saved." : `Added ${d.name}.` };
}

/** Marks a labourer as stopped working (no allowance for later weeks) or back at work. */
export async function setLabourWorking(id: string, working: boolean): Promise<{ ok: boolean }> {
  await requireRole("PRODUCTION", "MASTER_ADMIN");
  await db.labour.updateMany({ where: { id }, data: working ? { active: true, endedAt: null } : { active: false, endedAt: new Date() } });
  refresh();
  return { ok: true };
}

"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { MIN_PASSWORD, hashPassword } from "@/lib/access-code";
import { ACCOUNTANT_STAFF_ROLES, isValidMobile } from "@/lib/roles";

const STAFF_ROLES = ["SELLER", "ACCOUNTANT", "CATALOG_ADMIN", "PRODUCTION", "MASTER_ADMIN"] as const;

const input = z.object({
  id: z.string().optional(), // empty = new staff member
  name: z.string().trim().min(2, { error: "Enter the name." }).max(80),
  mobile: z
    .string()
    .transform((s) => s.replace(/\D/g, "").slice(-10))
    .refine(isValidMobile, { error: "Enter a 10-digit mobile number." }),
  role: z.enum(STAFF_ROLES, { error: "Pick a role." }),
  branchId: z.string(),
  status: z.enum(["ACTIVE", "SUSPENDED", "PENDING"]),
  password: z.string().max(64),
  // Working hours: both optional, "HH:MM" (Indian time).
  workStart: z.string().trim().refine((s) => s === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), { error: "Pick a time." }),
  // Weekly allowance per day present, in rupees: empty = not applicable.
  dailyAllowance: z.string().trim().refine((s) => s === "" || (/^\d{1,5}$/.test(s) && Number(s) >= 1), { error: "Enter the rupees per day, e.g. 100." }),
  workEnd: z.string().trim().refine((s) => s === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), { error: "Pick a time." }),
});

export type StaffResult = { ok: true; message: string } | { ok: false; fields: Record<string, string> };

/**
 * Master admin adds or edits a staff account: name, mobile number, role, showroom, password
 * (blank = keep the current one) and whether the account is active. The accountant can do the same for
 * sellers, catalog admins and production staff, but cannot set working hours or the weekly allowance.
 */
export async function saveStaff(raw: unknown): Promise<StaffResult> {
  const admin = await requireRole("MASTER_ADMIN", "ACCOUNTANT");
  const byAccountant = admin.role === "ACCOUNTANT";
  const allowedForAccountant = (r: string) => (ACCOUNTANT_STAFF_ROLES as readonly string[]).includes(r);
  const parsed = input.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { ok: false, fields };
  }
  const d = parsed.data;
  const isNew = !d.id;
  const fields: Record<string, string> = {};

  if (d.role === "SELLER" && !d.branchId) fields.branchId = "Sellers need a showroom.";
  else if (d.role !== "MASTER_ADMIN" && !d.branchId) fields.branchId = "Pick the showroom where they mark attendance.";
  if (isNew && d.password.length < MIN_PASSWORD) fields.password = `Set a password of at least ${MIN_PASSWORD} characters.`;
  if (!isNew && d.password && d.password.length < MIN_PASSWORD) fields.password = `At least ${MIN_PASSWORD} characters, or leave it empty.`;
  if (d.branchId && !(await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true } }))) fields.branchId = "Pick a showroom.";

  const sameMobile = await db.user.findUnique({ where: { mobile: d.mobile }, select: { id: true, role: true, name: true } });
  if (sameMobile && sameMobile.id !== d.id) {
    fields.mobile = sameMobile.role === "CUSTOMER" ? "This number is a customer's account." : `This number already belongs to ${sameMobile.name}.`;
  }
  if (byAccountant && !allowedForAccountant(d.role)) fields.role = "You can add sellers, catalog admins and production staff.";
  if (d.workStart && d.workEnd && d.workEnd <= d.workStart) fields.workEnd = "The out time must be after the in time.";
  if (d.id === admin.id && (d.status !== "ACTIVE" || d.role !== "MASTER_ADMIN")) fields.role = "You can't remove your own master admin access.";
  if (Object.keys(fields).length) return { ok: false, fields };

  const passwordHash = d.password ? await hashPassword(d.password) : undefined;
  const data = {
    name: d.name,
    mobile: d.mobile,
    role: d.role,
    branchId: d.branchId || null,
    status: d.status,
    // Working hours and the weekly allowance are the master admin's to set.
    ...(byAccountant ? {} : { workStart: d.workStart || null, workEnd: d.workEnd || null, dailyAllowance: d.dailyAllowance ? Number(d.dailyAllowance) : null }),
    ...(passwordHash ? { passwordHash, failedLogins: 0, lockedUntil: null } : {}),
  };

  if (isNew) {
    await db.user.create({ data });
  } else {
    const existing = await db.user.findUnique({ where: { id: d.id }, select: { role: true } });
    if (!existing || existing.role === "CUSTOMER") return { ok: false, fields: { name: "This account can't be edited here." } };
    if (byAccountant && !allowedForAccountant(existing.role)) return { ok: false, fields: { name: "Only the master admin can change this account." } };
    await db.user.update({ where: { id: d.id }, data });
  }
  refresh();
  const parts = [isNew ? `Added ${d.name}.` : "Saved."];
  if (passwordHash) parts.push("New password set — tell them in person.");
  return { ok: true, message: parts.join(" ") };
}

/** Frees someone's attendance from their old phone: the next phone they mark attendance from becomes theirs. */
export async function resetStaffPhone(id: string): Promise<{ ok: boolean; message: string }> {
  await requireRole("MASTER_ADMIN");
  const user = await db.user.findUnique({ where: { id }, select: { role: true, name: true } });
  if (!user || user.role === "CUSTOMER") return { ok: false, message: "Staff member not found." };
  await db.user.update({ where: { id }, data: { attendanceDeviceId: null } });
  refresh();
  return { ok: true, message: `Phone reset. ${user.name}'s next attendance registers their new phone.` };
}

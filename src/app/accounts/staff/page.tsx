import type { Metadata } from "next";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACCOUNTANT_STAFF_ROLES, ROLE_LABEL, type RoleName } from "@/lib/roles";
import { StaffForm } from "@/app/admin/(panel)/staff/staff-form";

export const metadata: Metadata = { title: "Staff" };

const STATUS_TONE: Record<string, string> = { ACTIVE: "bg-green-100 text-green-800", SUSPENDED: "bg-red-100 text-red-800", PENDING: "bg-amber-100 text-amber-800" };
const when = (d: Date | null) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never");

/** Accountant: add staff and edit their name, number, showroom, password and whether they can sign in. */
export default async function AccountantStaffPage() {
  await connection();
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const roles = [...ACCOUNTANT_STAFF_ROLES];
  const [staff, branches] = await Promise.all([
    db.user.findMany({
      where: { role: { in: roles } },
      orderBy: [{ status: "asc" }, { role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, mobile: true, role: true, status: true, branchId: true, lastLoginAt: true, passwordHash: true, branch: { select: { name: true } } },
    }),
    db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold">Staff</h1>
      <p className="mb-4 text-sm text-muted">Add sellers, catalog admins and production staff, and set their password and showroom. Working hours and allowances are set by the master admin.</p>

      <details className="mb-5 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 font-semibold text-brand">+ Add staff member</summary>
        <div className="border-t border-border p-4">
          <StaffForm branches={branches} roles={roles} simple />
        </div>
      </details>

      {staff.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No staff yet.</p>
      ) : (
        <ul className="space-y-3">
          {staff.map((u) => (
            <li key={u.id} className="rounded-xl border border-border bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{u.name}</p>
                  <p className="text-sm text-muted">
                    {u.mobile} · {ROLE_LABEL[u.role as RoleName]}
                    {u.branch && ` · ${u.branch.name}`}
                  </p>
                  <p className="mt-1 text-xs text-muted">Last sign-in: {when(u.lastLoginAt)}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_TONE[u.status]}`}>{u.status === "ACTIVE" ? "Active" : u.status === "SUSPENDED" ? "Suspended" : "Waiting approval"}</span>
                  <span className={`rounded-full px-2 py-0.5 ${u.passwordHash ? "bg-brand-soft text-brand" : "bg-amber-100 text-amber-800"}`}>{u.passwordHash ? "Password set" : "No password"}</span>
                </div>
              </div>
              <details className="border-t border-border">
                <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-brand">Edit</summary>
                <div className="border-t border-border p-4">
                  <StaffForm
                    branches={branches}
                    roles={roles}
                    simple
                    staff={{ id: u.id, name: u.name, mobile: u.mobile, role: u.role, status: u.status, branchId: u.branchId ?? "", hasPassword: Boolean(u.passwordHash), workStart: "", workEnd: "", dailyAllowance: null }}
                  />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

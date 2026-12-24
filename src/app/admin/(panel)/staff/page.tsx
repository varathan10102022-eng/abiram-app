import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/roles";
import { timingLabel } from "@/lib/attendance";
import { LabourList } from "@/app/production/labours/labour-list";
import { StaffForm, ResetPhoneButton } from "./staff-form";

export const metadata: Metadata = { title: "Staff" };

const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  SUSPENDED: "bg-red-100 text-red-800",
  PENDING: "bg-amber-100 text-amber-800",
};

function when(d: Date | null) {
  if (!d) return "Never";
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Master admin: everyone who works here, in two tabs — staff (with sign-in) and production's contract labourers. */
export default async function AdminStaffPage({ searchParams }: PageProps<"/admin/staff">) {
  const me = await requireRole("MASTER_ADMIN");
  const labour = (await searchParams).tab === "labour";
  const [staffCount, labourCount] = await Promise.all([db.user.count({ where: { role: { not: "CUSTOMER" } } }), db.labour.count()]);
  const tab = (active: boolean) => `flex-1 rounded-lg px-4 py-2.5 text-center text-sm font-semibold ${active ? "bg-brand text-white" : "text-muted hover:bg-brand-soft"}`;
  return (
    <>
      <PageHeader
        title="Staff"
        subtitle={
          labour
            ? "Contract labourers added by production. They don't sign in. You can add and edit them here too."
            : "Add employees, set their sign-in password and showroom. Sellers and accountants mark attendance from their own phone at their showroom — reset it here when they change phones."
        }
      />
      <nav aria-label="Staff or labour" className="mb-5 flex gap-1 rounded-xl border border-border bg-surface p-1 sm:max-w-sm">
        <Link href="/admin/staff" aria-current={labour ? undefined : "page"} className={tab(!labour)}>Staff ({staffCount})</Link>
        <Link href="/admin/staff?tab=labour" aria-current={labour ? "page" : undefined} className={tab(labour)}>Labour ({labourCount})</Link>
      </nav>
      {labour ? <LabourList /> : <StaffAccounts meId={me.id} />}
    </>
  );
}

/** Staff accounts — who can sign in, with which password, at which showroom, from which phone. */
async function StaffAccounts({ meId }: { meId: string }) {
  const [staff, branches] = await Promise.all([
    db.user.findMany({
      where: { role: { not: "CUSTOMER" } },
      orderBy: [{ status: "asc" }, { role: "asc" }, { name: "asc" }],
      select: {
        id: true, name: true, mobile: true, role: true, status: true, branchId: true, lastLoginAt: true,
        passwordHash: true, attendanceDeviceId: true, workStart: true, workEnd: true, dailyAllowance: true, branch: { select: { name: true } },
      },
    }),
    db.branch.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <details className="mb-5 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-5 py-3 font-semibold text-brand">+ Add staff member</summary>
        <div className="border-t border-border p-5">
          <StaffForm branches={branches} />
        </div>
      </details>

      <ul className="space-y-3">
        {staff.map((u) => (
          <li key={u.id} className="rounded-xl border border-border bg-surface">
            <div className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {u.name} {u.id === meId && <span className="text-xs font-normal text-muted">(you)</span>}
                </p>
                <p className="text-sm text-muted">
                  {u.mobile} · {ROLE_LABEL[u.role]}
                  {u.branch && ` · ${u.branch.name}`}
                </p>
                {(u.workStart || u.workEnd) && (
                  <p className="mt-0.5 text-sm font-medium text-brand">🕘 {timingLabel(u.workStart, u.workEnd)}</p>
                )}
                <p className={`text-sm ${u.dailyAllowance ? "font-medium text-emerald-800" : "text-muted"}`}>
                  💰 {u.dailyAllowance ? `Weekly allowance ₹${u.dailyAllowance.toLocaleString("en-IN")} a day` : "Weekly allowance: not applicable"}
                </p>
                <p className="mt-1 text-xs text-muted">Last sign-in: {when(u.lastLoginAt)}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_TONE[u.status]}`}>
                  {u.status === "ACTIVE" ? "Active" : u.status === "SUSPENDED" ? "Suspended" : "Waiting approval"}
                </span>
                <span className={`rounded-full px-2 py-0.5 ${u.passwordHash ? "bg-brand-soft text-brand" : "bg-amber-100 text-amber-800"}`}>
                  {u.passwordHash ? "Password set" : "No password"}
                </span>
                {u.role !== "MASTER_ADMIN" && (
                  <span className={`rounded-full px-2 py-0.5 ${u.attendanceDeviceId ? "bg-brand-soft text-brand" : "bg-gray-100 text-gray-700"}`}>
                    {u.attendanceDeviceId ? "📱 Phone registered" : "📱 No phone yet"}
                  </span>
                )}
              </div>
            </div>
            <details className="border-t border-border">
              <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-brand">Edit</summary>
              <div className="space-y-4 border-t border-border p-4">
                <StaffForm
                  branches={branches}
                  staff={{ id: u.id, name: u.name, mobile: u.mobile, role: u.role, status: u.status, branchId: u.branchId ?? "", hasPassword: Boolean(u.passwordHash), workStart: u.workStart ?? "", workEnd: u.workEnd ?? "", dailyAllowance: u.dailyAllowance }}
                />
                {u.attendanceDeviceId && <ResetPhoneButton id={u.id} name={u.name} />}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}

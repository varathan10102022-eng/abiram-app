"use client";

import { useState, useTransition } from "react";
import { resetStaffPhone, saveStaff } from "./actions";
import { limitMobile, tenDigits } from "@/lib/mobile-input";

type Staff = { id: string; name: string; mobile: string; role: string; status: string; branchId: string; hasPassword: boolean; workStart: string; workEnd: string; dailyAllowance: number | null };

const ROLES = [
  { value: "SELLER", label: "Sales person" },
  { value: "ACCOUNTANT", label: "Accountant (all showrooms)" },
  { value: "CATALOG_ADMIN", label: "Catalog admin" },
  { value: "PRODUCTION", label: "Production" },
  { value: "MASTER_ADMIN", label: "Master admin" },
];

/** Add a staff member (no `staff`) or edit one. */
export function StaffForm({ branches, staff, roles, simple = false }: { branches: { id: string; name: string }[]; staff?: Staff; roles?: string[]; simple?: boolean }) {
  const roleList = roles ? ROLES.filter((r) => roles.includes(r.value)) : ROLES;
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [allowanceOn, setAllowanceOn] = useState(Boolean(staff?.dailyAllowance));
  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="block text-xs text-red-700">{fields[k]}</span>;

  return (
    <form
      noValidate
      onChange={() => setMessage("")}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await saveStaff({
            id: staff?.id, name: get("name"), mobile: get("mobile"), role: get("role"),
            branchId: get("branchId"), status: get("status"), password: get("password"),
            workStart: get("workStart"), workEnd: get("workEnd"),
            dailyAllowance: allowanceOn ? get("dailyAllowance") : "",
          });
          if (res.ok) {
            setFields({});
            setMessage(res.message);
            if (staff) (form.elements.namedItem("password") as HTMLInputElement).value = "";
            else form.reset();
          } else setFields(res.fields);
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" defaultValue={staff?.name} autoComplete="off" className={box("name")} />
        {err("name")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Mobile number <span className="font-normal text-muted">(used to sign in)</span></span>
        <input name="mobile" defaultValue={tenDigits(staff?.mobile ?? "")} inputMode="numeric" onInput={limitMobile} autoComplete="off" placeholder="10-digit mobile" className={box("mobile")} />
        {err("mobile")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Role</span>
        <select name="role" defaultValue={staff?.role ?? "SELLER"} className={box("role")}>
          {roleList.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {err("role")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Showroom</span>
        <select name="branchId" defaultValue={staff?.branchId ?? ""} className={box("branchId")}>
          <option value="">— None (not at a showroom) —</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <span className="block text-xs text-muted">Where they mark attendance (their phone must be there). Sellers also sell from this showroom.</span>
        {err("branchId")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">
          {staff ? (staff.hasPassword ? "New password" : "Set password") : "Password"}{" "}
          <span className="font-normal text-muted">{staff ? "(leave empty to keep)" : "(at least 6 characters)"}</span>
        </span>
        <div className="mt-1 flex gap-2">
          <input name="password" type={showPw ? "text" : "password"} autoComplete="new-password" maxLength={64} className={`${box("password")} mt-0 flex-1`} />
          <button type="button" onClick={() => setShowPw((v) => !v)} className="rounded-lg border border-border px-3 text-xs">
            {showPw ? "Hide" : "Show"}
          </button>
        </div>
        {err("password")}
      </label>
      {!simple && (
      <fieldset className="rounded-lg border border-border p-3 sm:col-span-2">
        <legend className="px-1 text-sm font-medium">Working hours</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm">In time</span>
            <input name="workStart" type="time" defaultValue={staff?.workStart ?? ""} className={box("workStart")} />
            {err("workStart")}
          </label>
          <label className="block">
            <span className="text-sm">Out time</span>
            <input name="workEnd" type="time" defaultValue={staff?.workEnd ?? ""} className={box("workEnd")} />
            {err("workEnd")}
          </label>
        </div>
        <span className="mt-1 block text-xs text-muted">
          e.g. 9:30 am to 9:00 pm. Coming in after the in time is marked Late; leaving before the out time shows Left early. Empty in time = the showroom&apos;s start time is used.
        </span>
      </fieldset>
      )}
      {!simple && (
      <fieldset className="rounded-lg border border-border p-3 sm:col-span-2">
        <legend className="px-1 text-sm font-medium">Weekly allowance</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm">Allowance</span>
            <select value={allowanceOn ? "yes" : "no"} onChange={(e) => setAllowanceOn(e.target.value === "yes")} className={box("dailyAllowance")}>
              <option value="no">Not applicable</option>
              <option value="yes">Applicable</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm">₹ per day present</span>
            <input
              name="dailyAllowance"
              type="number"
              inputMode="numeric"
              min={1}
              disabled={!allowanceOn}
              defaultValue={staff?.dailyAllowance ?? ""}
              placeholder={allowanceOn ? "e.g. 100" : "—"}
              className={`${box("dailyAllowance")} disabled:bg-stone-100 disabled:text-muted`}
            />
          </label>
        </div>
        {err("dailyAllowance")}
        <span className="mt-1 block text-xs text-muted">
          e.g. ₹100 a day. Each week (Sunday to Saturday) they get this for every day they were present — 7 days present = 7 days&apos; allowance. It appears on the accountant&apos;s Allowance page for paying on Saturday.
        </span>
      </fieldset>
      )}
      <label className="block">
        <span className="text-sm font-medium">Account</span>
        <select name="status" defaultValue={staff?.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE"} className={box("status")}>
          <option value="ACTIVE">Active — can sign in</option>
          <option value="SUSPENDED">Suspended — can&apos;t sign in</option>
        </select>
        {err("status")}
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : staff ? "Save changes" : "Add staff member"}
        </button>
        {message && <span className="text-sm text-green-700">{message}</span>}
      </div>
    </form>
  );
}

/** Lets someone register a new phone for attendance after changing phones. */
export function ResetPhoneButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-brand-soft/50 p-3 text-sm">
      <span className="flex-1">Attendance is locked to {name}&apos;s phone. Changed phones?</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Reset ${name}'s attendance phone? The next phone they mark attendance from becomes theirs.`)) return;
          start(async () => setMessage((await resetStaffPhone(id)).message));
        }}
        className="rounded-lg border border-brand px-3 py-1.5 font-medium text-brand disabled:opacity-60"
      >
        {pending ? "Resetting…" : "Reset phone"}
      </button>
      {message && <span className="w-full text-green-700">{message}</span>}
    </div>
  );
}

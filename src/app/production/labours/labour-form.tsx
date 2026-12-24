"use client";

import { useState, useTransition } from "react";
import { saveLabour, setLabourWorking } from "./actions";
import { limitMobile, tenDigits } from "@/lib/mobile-input";

type Labour = { id: string; name: string; phone: string; weeklyAllowance: number };

/** Add a labourer (no `labour`) or edit one. */
export function LabourForm({ labour }: { labour?: Labour }) {
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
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
          const res = await saveLabour({ id: labour?.id, name: get("name"), phone: get("phone"), weeklyAllowance: get("weeklyAllowance") });
          if (res.ok) {
            setFields({});
            setMessage(res.message);
            if (!labour) form.reset();
          } else setFields(res.fields);
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" defaultValue={labour?.name} autoComplete="off" className={box("name")} />
        {err("name")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Phone <span className="font-normal text-muted">(optional)</span></span>
        <input name="phone" defaultValue={tenDigits(labour?.phone ?? "")} inputMode="numeric" onInput={limitMobile} autoComplete="off" placeholder="10-digit mobile" className={box("phone")} />
        {err("phone")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Weekly allowance (₹ per week)</span>
        <input name="weeklyAllowance" type="number" inputMode="numeric" min={0} defaultValue={labour?.weeklyAllowance ?? ""} placeholder="e.g. 3000" className={box("weeklyAllowance")} />
        <span className="block text-xs text-muted">Shown to the accountant every week, to pay on Saturday.</span>
        {err("weeklyAllowance")}
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : labour ? "Save changes" : "Add labour"}
        </button>
        {message && <span className="text-sm text-green-700">{message}</span>}
      </div>
    </form>
  );
}

/** Stopped working / back at work. */
export function WorkingButton({ id, name, working }: { id: string; name: string; working: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (working && !confirm(`Mark ${name} as stopped working? No allowance is added for later weeks.`)) return;
        start(async () => {
          await setLabourWorking(id, !working);
        });
      }}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${working ? "border-border text-muted hover:bg-brand-soft" : "border-brand text-brand hover:bg-brand-soft"}`}
    >
      {pending ? "…" : working ? "Stopped working" : "Back to work"}
    </button>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { bookVisit } from "../lead-actions";
import { VISIT_SLOTS } from "@/lib/showrooms";
import { limitMobile } from "@/lib/mobile-input";

export function VisitForm({
  showrooms,
  initialBranch,
  minDate,
  maxDate,
}: {
  showrooms: { id: string; name: string }[];
  initialBranch: string;
  minDate: string;
  maxDate: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ branch: string; date: string; slot: string } | null>(null);

  // The form streams in after the page, so the browser can't jump to #book by itself.
  useEffect(() => {
    if (window.location.hash === "#book") document.getElementById("book")?.scrollIntoView();
  }, []);

  if (done) {
    const day = new Date(`${done.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    return (
      <div className="mt-6 rounded-xl bg-emerald-50 p-5 text-emerald-900">
        <p className="font-semibold">✓ Visit booked at {done.branch}</p>
        <p className="mt-1 text-sm">
          {day}, {done.slot.split(" (")[0].toLowerCase()}. Our team will call you to confirm.
        </p>
        <button type="button" onClick={() => setDone(null)} className="mt-3 text-sm underline">Book another visit</button>
      </div>
    );
  }

  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2.5 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="text-xs text-red-700">{fields[k]}</span>;

  return (
    <form
      noValidate
      className="mt-6 grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "");
        setError("");
        start(async () => {
          const res = await bookVisit({
            name: get("name"), mobile: get("mobile"), branchId: get("branchId"), date: get("date"),
            slot: get("slot"), note: get("note"), website: get("website"),
          });
          if (res.ok) {
            setFields({});
            setDone({ branch: res.branch, date: get("date"), slot: get("slot") });
          } else {
            setError(res.error);
            setFields(res.fields ?? {});
          }
        });
      }}
    >
      <label className="block">
        <span className="text-sm font-medium">Your name</span>
        <input name="name" autoComplete="name" className={box("name")} />
        {err("name")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Mobile number</span>
        <input name="mobile" inputMode="numeric" autoComplete="tel-national" onInput={limitMobile} placeholder="10-digit mobile" className={box("mobile")} />
        {err("mobile")}
      </label>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">Showroom</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {showrooms.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="radio" name="branchId" value={s.id} defaultChecked={s.id === initialBranch} className="accent-[var(--color-brand)]" />
              {s.name}
            </label>
          ))}
        </div>
        {err("branchId")}
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium">Day</span>
        <input type="date" name="date" min={minDate} max={maxDate} defaultValue={minDate} className={box("date")} />
        {err("date")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Time</span>
        <select name="slot" defaultValue={VISIT_SLOTS[2]} className={box("slot")}>
          {VISIT_SLOTS.map((s) => <option key={s}>{s}</option>)}
        </select>
        {err("slot")}
      </label>
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">What are you looking for? <span className="font-normal text-muted">(optional)</span></span>
        <textarea name="note" rows={2} maxLength={300} placeholder="e.g. teak cot 6 x 6½, 5 seater corner sofa" className={box("note")} />
        {err("note")}
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <div className="sm:col-span-2">
        {error && !Object.keys(fields).length && <p className="mb-2 text-sm text-red-700">{error}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60 sm:w-auto">
          {pending ? "Booking…" : "Book my visit"}
        </button>
      </div>
    </form>
  );
}

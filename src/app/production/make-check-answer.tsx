"use client";

import { useState, useTransition } from "react";
import { answerMakeCheck } from "./actions";

/** Yes (with days) / No (with reason) for one "can we make it?" request. */
export function MakeCheckAnswer({ itemId, defaultDays }: { itemId: string; defaultDays: number }) {
  const [mode, setMode] = useState<"yes" | "no" | null>(null);
  const [days, setDays] = useState(String(defaultDays));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function send(yes: boolean) {
    setError("");
    start(async () => {
      const r = await answerMakeCheck(itemId, { yes, days: Number(days), note });
      if (!r.ok) setError(r.error);
    });
  }

  const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";
  if (!mode) {
    return (
      <div className="flex gap-2">
        <button type="button" onClick={() => setMode("yes")} className="flex-1 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
          ✓ Yes, we can
        </button>
        <button type="button" onClick={() => setMode("no")} className="flex-1 rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50">
          ✗ No
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {mode === "yes" ? (
        <label className="block text-sm">
          Days needed
          <input className={`${field} mt-1`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
        </label>
      ) : null}
      <label className="block text-sm">
        {mode === "yes" ? "Note (optional)" : "Why not?"}
        <input
          className={`${field} mt-1`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={mode === "yes" ? "e.g. wood available, start Monday" : "e.g. no machine for this carving"}
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => send(mode === "yes")}
          className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${mode === "yes" ? "bg-emerald-700 hover:bg-emerald-800" : "bg-red-700 hover:bg-red-800"}`}
        >
          {pending ? "Sending…" : mode === "yes" ? "Send Yes" : "Send No"}
        </button>
        <button type="button" onClick={() => setMode(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm hover:bg-brand-soft">
          Back
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

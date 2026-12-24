"use client";

import { useState, useTransition } from "react";
import { MAX_CUSTOM_DAYS } from "@/lib/custom-order-input";
import { answerCustomOrder } from "../actions";

export function ProductionAnswer({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [back, setBack] = useState(false);
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const send = (yes: boolean) =>
    start(async () => {
      const res = await answerCustomOrder(id, { yes, days: Number(days), note });
      setError(res.ok ? "" : res.error);
    });
  const inputCls = "w-full rounded-lg border border-border bg-surface px-3 py-2";
  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-brand bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{back ? "Send back to the seller" : "Can we make it?"}</h2>
      {!back && (
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Days needed</span>
          <input className={`${inputCls} max-w-32`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder={`1–${MAX_CUSTOM_DAYS}`} />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{back ? "What should the seller correct, or why can't we make it?" : "Note (optional)"}</span>
        <textarea className={inputCls} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={pending} onClick={() => send(!back)} className={`rounded-lg px-5 py-2.5 font-medium text-white disabled:opacity-60 ${back ? "bg-red-700" : "bg-brand hover:bg-brand-strong"}`}>
          {pending ? "Saving…" : back ? "Send back" : "Yes, we can make it"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setBack(!back);
            setError("");
          }}
          className="rounded-lg border border-border px-5 py-2.5 font-medium hover:bg-brand-soft disabled:opacity-60"
        >
          {back ? "Go back" : "No, send back"}
        </button>
      </div>
    </section>
  );
}

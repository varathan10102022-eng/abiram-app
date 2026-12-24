"use client";

import { useState, useTransition } from "react";
import { approveCustomOrder, returnCustomOrder } from "../actions";

export function CatalogAnswer({ id, name: initialName }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  const [back, setBack] = useState(false);
  const [name, setName] = useState(initialName);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const inputCls = "w-full rounded-lg border border-border bg-surface px-3 py-2";
  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-brand bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{back ? "Send back to the seller" : "Approve this order?"}</h2>
      {back ? (
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">What should the seller correct?</span>
          <textarea className={inputCls} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      ) : (
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Product name</span>
          <input className={inputCls} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <span className="mt-1.5 block text-xs text-muted">Printed on the job card and the bill. It is not shown on the website. The factory starts as soon as you approve.</span>
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = back ? await returnCustomOrder(id, reason) : await approveCustomOrder(id, name);
              setError(res.ok ? "" : res.error);
            })
          }
          className={`rounded-lg px-5 py-2.5 font-medium text-white disabled:opacity-60 ${back ? "bg-red-700" : "bg-brand hover:bg-brand-strong"}`}
        >
          {pending ? "Saving…" : back ? "Send back" : "Approve and send to factory"}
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
          {back ? "Go back" : "Send back to seller"}
        </button>
      </div>
    </section>
  );
}

"use client";

import { useState, useTransition } from "react";
import type { ProductionStatus } from "@prisma/client";
import { updateProductionOrder, type ProductionStep } from "../actions";

/** The buttons above a job card: accept, start, update progress, mark done, report a problem. */
export function ProductionControls({
  id,
  status,
  progress,
  flagReason,
}: {
  id: string;
  status: ProductionStatus;
  progress: number;
  flagReason: string | null;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [reason, setReason] = useState("");
  const [pct, setPct] = useState(Math.min(99, Math.max(progress, 10)));

  const run = (step: ProductionStep, opts?: { progress?: number; reason?: string }) =>
    start(async () => {
      setError("");
      const res = await updateProductionOrder(id, step, opts);
      if (!res.ok) setError(res.error);
      else setFlagging(false);
    });

  const btn = "rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60";
  const primary = `${btn} bg-brand text-white hover:bg-brand-strong`;
  const secondary = `${btn} border border-border bg-surface hover:bg-brand-soft`;

  if (status === "COMPLETED") {
    return (
      <p className="mx-auto max-w-3xl rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200 print:hidden">
        ✓ Made and ready. The showroom has been told.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3 rounded-xl border border-border bg-surface p-4 print:hidden">
      {status === "FLAGGED" && flagReason && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">Problem reported: {flagReason}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {(status === "PENDING_ACCEPTANCE" || status === "FLAGGED") && (
          <button type="button" disabled={pending} onClick={() => run("accept")} className={primary}>✓ Accept order</button>
        )}
        {status === "ACCEPTED" && (
          <button type="button" disabled={pending} onClick={() => run("start")} className={primary}>▶ Start work</button>
        )}
        {status === "IN_PROGRESS" && (
          <>
            <label className="flex items-center gap-2 text-sm">
              Progress
              <input
                type="range"
                min={5}
                max={95}
                step={5}
                value={pct}
                onChange={(e) => setPct(Number(e.target.value))}
                className="w-32 accent-[var(--color-brand)]"
              />
              <span className="w-10 tabular-nums">{pct}%</span>
            </label>
            <button type="button" disabled={pending} onClick={() => run("progress", { progress: pct })} className={secondary}>Save progress</button>
            <button type="button" disabled={pending} onClick={() => run("complete")} className={primary}>✓ Mark as made</button>
          </>
        )}
        {status !== "FLAGGED" && (
          <button type="button" disabled={pending} onClick={() => setFlagging((v) => !v)} className="ml-auto text-sm text-red-700 underline">
            Report a problem
          </button>
        )}
      </div>
      {flagging && (
        <div className="flex flex-wrap gap-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="e.g. Teak wood not in stock, need 1 more week"
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          />
          <button type="button" disabled={pending} onClick={() => run("flag", { reason })} className={`${btn} bg-red-700 text-white`}>
            Send to showroom
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { finishCount, startCount } from "./actions";

const OFFLINE = "Not saved. Check the internet and try again.";

export function StartCountButton({ branchId, label }: { branchId: string; label: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await startCount(branchId);
            if (res) setError(res.error);
          })
        }
        className="min-h-12 w-full rounded-lg bg-brand px-4 py-3 text-base font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
      >
        {pending ? "Starting…" : label}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function FinishCountButton({ countId, left }: { countId: string; left: number }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const warn = left > 0 ? `${left} item${left === 1 ? " is" : "s are"} not counted yet. Their stock will stay as it is.\n\n` : "";
          if (!confirm(`${warn}Finish this stock count?`)) return;
          setError("");
          start(async () => {
            const res = await finishCount(countId);
            if (res) setError(res.error || OFFLINE);
          });
        }}
        className="min-h-12 w-full rounded-lg border-2 border-brand bg-surface px-4 py-3 text-base font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
      >
        {pending ? "Finishing…" : "Finish stock count"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

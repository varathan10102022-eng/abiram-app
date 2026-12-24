"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { updateProductionOrder, type ProductionStep } from "./actions";

type Status = "PENDING_ACCEPTANCE" | "ACCEPTED" | "FLAGGED" | "IN_PROGRESS";

const NEXT: Record<Status, { step: ProductionStep; label: string; ready?: boolean }> = {
  PENDING_ACCEPTANCE: { step: "accept", label: "Accept" },
  FLAGGED: { step: "accept", label: "Accept again" },
  ACCEPTED: { step: "start", label: "Start work" },
  IN_PROGRESS: { step: "complete", label: "✓ Ready", ready: true },
};

/** One tap on a pending order: accept it, start it, or mark it Ready (the showroom is told and handles delivery). */
export function OrderActions({ id, status, orderNo }: { id: string; status: Status; orderNo: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const next = NEXT[status];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (next.ready && !confirm(`Mark ${orderNo} as ready? The showroom is told, and the seller handles the delivery.`)) return;
          start(async () => {
            const res = await updateProductionOrder(id, next.step);
            setError(res.ok ? "" : res.error);
          });
        }}
        className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${next.ready ? "bg-emerald-600 text-white" : "bg-brand text-white"}`}
      >
        {pending ? "Saving…" : next.label}
      </button>
      <Link href={`/production/${id}`} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
        Job card
      </Link>
      {error && <p className="w-full text-xs text-red-700">{error}</p>}
    </div>
  );
}

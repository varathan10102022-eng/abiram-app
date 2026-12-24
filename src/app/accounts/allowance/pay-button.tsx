"use client";

import { useState, useTransition } from "react";
import { markAllowancePaid, markLabourPaid, undoAllowancePaid, undoLabourPaid } from "./actions";

/** `userId` is a staff member's id, or a labourer's id when `labour` is set. */
export function PayButton({ userId, weekStart, name, amount, canPay, labour = false }: { userId: string; weekStart: string; name: string; amount: string; canPay: boolean; labour?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="text-right">
      <button
        type="button"
        disabled={pending || !canPay}
        title={canPay ? "" : "Paid from Saturday, when the week is complete"}
        onClick={() => {
          if (!confirm(`Mark ${amount} as paid to ${name}?`)) return;
          start(async () => {
            const res = await (labour ? markLabourPaid : markAllowancePaid)(userId, weekStart);
            setError(res.ok ? "" : res.error);
          });
        }}
        className="rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
      >
        {pending ? "Saving…" : "Mark paid"}
      </button>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function UndoButton({ userId, weekStart, name, labour = false }: { userId: string; weekStart: string; name: string; labour?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Take back the "paid" mark for ${name}?`)) return;
        start(async () => {
          await (labour ? undoLabourPaid : undoAllowancePaid)(userId, weekStart);
        });
      }}
      className="text-xs text-brand underline disabled:opacity-50"
    >
      {pending ? "…" : "Undo"}
    </button>
  );
}

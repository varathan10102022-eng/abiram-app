"use client";

import { useState, useTransition } from "react";
import { cancelCustomOrder } from "../actions";

export function CancelCustomOrder({ id, orderNo }: { id: string; orderNo: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="mt-8">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Cancel ${orderNo}? This can't be undone.`)) return;
          start(async () => {
            const res = await cancelCustomOrder(id);
            setError(res.ok ? "" : res.error);
          });
        }}
        className="text-sm text-red-700 underline disabled:opacity-60"
      >
        {pending ? "Cancelling…" : "Cancel this order"}
      </button>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

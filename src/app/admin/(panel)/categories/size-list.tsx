"use client";

import { useState, useTransition } from "react";
import { addSize, removeSize } from "./actions";

/** The sizes sellers pick from when they make a custom order in this category. */
export function SizeList({ categoryId, sizes }: { categoryId: string; sizes: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) =>
    start(async () => {
      const res = await action();
      setError(res.ok ? "" : res.error);
      if (res.ok) after?.();
    });
  return (
    <div className="border-t border-border pt-3">
      <p className="text-sm font-medium">Sizes for custom orders</p>
      {sizes.length === 0 && <p className="mt-1 text-xs text-muted">None yet. Sellers type the size.</p>}
      <ul className="mt-2 flex flex-wrap gap-2">
        {sizes.map((s) => (
          <li key={s.id} className="inline-flex items-center gap-1 rounded-full border border-border py-1 pl-3 pr-1 text-sm">
            {s.name}
            <button type="button" disabled={pending} onClick={() => run(() => removeSize(s.id))} aria-label={`Remove ${s.name}`} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-brand-soft hover:text-foreground disabled:opacity-60">
              ×
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addSize(categoryId, name), () => setName(""));
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. 5 seater" aria-label="New size" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <button disabled={pending || !name.trim()} className="rounded-lg border border-brand px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-60">Add</button>
      </form>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { deleteRate, searchModels, setCategoryRate, setModelRate, type ModelHit } from "./actions";

/** One model-specific rate: `id` is the rate's own id, `productId` the model it is for. */
export type RateRow = { id: string; productId: string; name: string; sku: string; category: string; amount: number };

const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/** One category: the amount per piece, or empty for "not set". */
export function CategoryRateRow({ id, name, amount }: { id: string; name: string; amount: number | null }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(amount === null ? "" : String(amount));
  const [state, setState] = useState<"" | "saved" | string>("");
  const changed = value !== (amount === null ? "" : String(amount));
  return (
    <li className="flex items-center gap-2 px-4 py-2.5">
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      <span className="text-sm text-muted">₹</span>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        value={value}
        onChange={(e) => { setValue(e.target.value); setState(""); }}
        placeholder="—"
        aria-label={`${name} rate per piece`}
        className="w-24 rounded-lg border border-border bg-surface px-2 py-1.5 text-right text-sm tabular-nums"
      />
      <button
        type="button"
        disabled={pending || !changed}
        onClick={() =>
          start(async () => {
            const res = await setCategoryRate(id, value);
            setState(res.ok ? "saved" : res.error);
          })
        }
        className="w-16 rounded-lg bg-brand px-2 py-1.5 text-sm font-semibold text-white disabled:opacity-30"
      >
        {pending ? "…" : state === "saved" && !changed ? "✓" : "Save"}
      </button>
      {state && state !== "saved" && <span className="basis-full text-xs text-red-700">{state}</span>}
    </li>
  );
}

/** Rates for single models: add one by searching, change or remove existing ones. */
export function ModelRates({ rates }: { rates: RateRow[] }) {
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ModelHit[]>([]);
  const [chosen, setChosen] = useState<ModelHit | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (chosen || q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const found = await searchModels(q);
      if (live) setHits(found);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, chosen]);

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
        <p className="text-sm font-medium">Add a rate for one model</p>
        {chosen ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/50 px-3 py-2 text-sm">
            <span className="min-w-0 truncate">{chosen.name} <span className="text-xs text-muted">{chosen.category} · {chosen.sku}</span></span>
            <button type="button" onClick={() => { setChosen(null); setHits([]); setQ(""); }} className="shrink-0 text-xs text-brand underline">Change</button>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the model by name or SKU, e.g. Kutchi cot" className={field} />
            {hits.length > 0 && (
              <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface text-sm">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => setChosen(h)} className="block w-full px-3 py-2 text-left hover:bg-brand-soft">
                      {h.name} <span className="text-xs text-muted">{h.category} · {h.sku}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">₹</span>
          <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="per piece" className="w-28 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
          <button
            type="button"
            disabled={pending || !chosen || !amount}
            onClick={() =>
              start(async () => {
                const res = await setModelRate(chosen!.id, amount);
                if (res.ok) { setChosen(null); setHits([]); setQ(""); setAmount(""); setError(""); }
                else setError(res.error);
              })
            }
            className="rounded-lg bg-brand px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {pending ? "Saving…" : "Add rate"}
          </button>
        </div>
        {error && <p className="text-xs text-red-700">{error}</p>}
      </div>

      {rates.length === 0 ? (
        <p className="text-sm text-muted">No model-specific rates. Every model uses its category&apos;s rate.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {rates.map((r) => (
            <ModelRow key={r.id} rate={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ModelRow({ rate }: { rate: RateRow }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(String(rate.amount));
  const [error, setError] = useState("");
  return (
    <li className="flex items-center gap-2 px-4 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{rate.name}</span>
        <span className="block truncate text-xs text-muted">{rate.category} · {rate.sku}</span>
      </span>
      <span className="text-sm text-muted">₹</span>
      <input type="number" inputMode="numeric" min={1} value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${rate.name} rate per piece`} className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-right text-sm tabular-nums" />
      <button
        type="button"
        disabled={pending || value === String(rate.amount)}
        onClick={() => start(async () => { const res = await setModelRate(rate.productId, value); setError(res.ok ? "" : res.error); })}
        className="rounded-lg bg-brand px-2.5 py-1.5 text-sm font-semibold text-white disabled:opacity-30"
      >
        Save
      </button>
      <button type="button" disabled={pending} onClick={() => start(async () => { await deleteRate(rate.id); })} aria-label={`Remove ${rate.name} rate`} className="px-1 text-lg leading-none text-muted hover:text-red-700">
        ×
      </button>
      {error && <span className="basis-full text-xs text-red-700">{error}</span>}
    </li>
  );
}

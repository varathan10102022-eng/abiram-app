"use client";

import { useEffect, useState, useTransition } from "react";
import { addAdvance, addWork, deleteAdvance, deleteWork, searchWorkModels, type WorkHit } from "./actions";

const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** An advance: how much, on which day (today unless changed), and an optional note. */
export function AdvanceForm({ labourId, today }: { labourId: string; today: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await addAdvance({ labourId, amount: get("amount"), date: get("date"), note: get("note") });
          if (res.ok) { setError(""); setDone(`Advance of ${inr(Number(get("amount")))} saved.`); form.reset(); (form.elements.namedItem("date") as HTMLInputElement).value = today; }
          else { setDone(""); setError(res.error); }
        });
      }}
      className="grid gap-3"
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Advance (₹)</span>
          <input name="amount" type="number" inputMode="numeric" min={1} placeholder="e.g. 2000" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Date</span>
          <input name="date" type="date" defaultValue={today} max={today} className={input} />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
        <input name="note" autoComplete="off" placeholder="e.g. for his daughter's fees" className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save advance"}</button>
        {done && <span className="text-sm text-green-700">{done}</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </form>
  );
}

/** Work done: the model, how many pieces and the day. The amount is worked out from the piece rate. */
export function WorkForm({ labourId, today }: { labourId: string; today: string }) {
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<WorkHit[]>([]);
  const [chosen, setChosen] = useState<WorkHit | null>(null);
  const [pieces, setPieces] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    if (chosen || q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const found = await searchWorkModels(q);
      if (live) setHits(found);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, chosen]);

  const n = Number(pieces);
  const amount = chosen?.rate && n > 0 ? n * chosen.rate : null;

  return (
    <div className="grid gap-3">
      <div>
        <span className="text-sm font-medium">Model he made</span>
        {chosen ? (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/50 px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium">{chosen.name}</span>
              <span className={`block text-xs ${chosen.rate === null ? "text-red-700" : "text-muted"}`}>
                {chosen.rate === null ? `No piece rate set for ${chosen.category} — set it under Piece rates` : `${chosen.category} · ${inr(chosen.rate)} a piece`}
              </span>
            </span>
            <button type="button" onClick={() => { setChosen(null); setHits([]); setQ(""); }} className="shrink-0 text-xs text-brand underline">Change</button>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or SKU, e.g. Kutchi cot" className={input} />
            {hits.length > 0 && (
              <ul className="mt-1 max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface text-sm">
                {hits.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => setChosen(h)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-brand-soft">
                      <span className="min-w-0 truncate">{h.name} <span className="text-xs text-muted">{h.category}</span></span>
                      <span className={`shrink-0 text-xs ${h.rate === null ? "text-red-700" : "text-muted"}`}>{h.rate === null ? "no rate" : `${inr(h.rate)}/pc`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Pieces</span>
          <input type="number" inputMode="numeric" min={1} value={pieces} onChange={(e) => setPieces(e.target.value)} placeholder="e.g. 4" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Date</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={input} />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !chosen || !pieces}
          onClick={() =>
            start(async () => {
              const res = await addWork({ labourId, productId: chosen!.id, pieces, date, note });
              if (res.ok) { setError(""); setDone(`Added ${n} × ${chosen!.name}.`); setChosen(null); setHits([]); setQ(""); setPieces(""); setNote(""); }
              else { setDone(""); setError(res.error); }
            })
          }
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {pending ? "Saving…" : amount !== null ? `Add work · ${inr(amount)}` : "Add work"}
        </button>
        {done && <span className="text-sm text-green-700">{done}</span>}
        {error && <span className="basis-full text-sm text-red-700">{error}</span>}
      </div>
    </div>
  );
}

/** Takes an entry back (typed by mistake). */
export function DeleteEntry({ kind, id, label }: { kind: "advance" | "work"; id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Remove ${label}`}
      onClick={() => {
        if (!confirm(`Remove ${label}?`)) return;
        start(async () => {
          await (kind === "advance" ? deleteAdvance : deleteWork)(id);
        });
      }}
      className="px-1 text-lg leading-none text-muted hover:text-red-700 disabled:opacity-50"
    >
      ×
    </button>
  );
}

"use client";

import { useState, useTransition } from "react";
import { addConsumable, moveConsumable, setConsumableActive, updateConsumable } from "./actions";

const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";
export const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export type ConsumableRow = { id: string; name: string; unit: string; quantity: number; reorderLevel: number | null; note: string; active: boolean; history: { id: string; when: string; text: string }[] };

const UNITS = ["pcs", "kg", "litre", "tin", "box", "packet", "bottle", "roll", "set"];

/** A new consumable item. */
export function NewConsumableForm() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await addConsumable({ name: get("name"), unit: get("unit") || "pcs", note: get("note"), quantity: get("quantity"), reorderLevel: get("reorderLevel") });
          if (res.ok) { setError(""); setMessage(res.message ?? "Added."); form.reset(); }
          else { setMessage(""); setError(res.error); }
        });
      }}
      className="grid gap-3"
    >
      <label className="block">
        <span className="text-sm font-medium">Item</span>
        <input name="name" autoComplete="off" placeholder="e.g. Fevicol SH, Thinner, Wood screw 2 inch, PU paint" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Unit</span>
          <input name="unit" list="consumable-units" defaultValue="pcs" autoComplete="off" className={input} />
          <datalist id="consumable-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        </label>
        <label className="block">
          <span className="text-sm font-medium">In hand now</span>
          <input name="quantity" type="number" inputMode="decimal" step="0.01" min={0} defaultValue={0} className={input} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Reorder at <span className="font-normal text-muted">(optional)</span></span>
          <input name="reorderLevel" type="number" inputMode="decimal" step="0.01" min={0} placeholder="e.g. 5" className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
          <input name="note" autoComplete="off" placeholder="e.g. brand, size" className={input} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Add item"}</button>
        {message && <span className="text-sm text-green-700">{message}</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </form>
  );
}

/** The stock sheet: search, low-stock filter, and every item with Received / Used. */
export function ConsumableSheet({ items }: { items: ConsumableRow[] }) {
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const isLow = (i: ConsumableRow) => i.active && i.reorderLevel !== null && i.quantity <= i.reorderLevel;
  const low = items.filter(isLow).length;
  const shown = items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()) && (!lowOnly || isLow(i)));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" aria-label="Search items" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <button
          type="button"
          onClick={() => setLowOnly((v) => !v)}
          aria-pressed={lowOnly}
          className={`rounded-full border px-3 py-1.5 text-sm ${lowOnly ? "border-amber-400 bg-amber-100 text-amber-900" : low > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-border bg-surface text-muted"}`}
        >
          Low stock <b>{low}</b>
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">{items.length === 0 ? "Nothing on the sheet yet. Add the first item above." : "No items match."}</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((i) => <ItemCard key={i.id} item={i} low={isLow(i)} />)}
        </ul>
      )}
    </>
  );
}

function ItemCard({ item, low }: { item: ConsumableRow; low: boolean }) {
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [panel, setPanel] = useState(false);
  const [error, setError] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      setError(res.ok ? "" : (res.error ?? "Something went wrong."));
      if (res.ok) after?.();
    });
  const clear = () => { setAmount(""); setNote(""); };

  return (
    <li className={`rounded-xl border bg-surface ${low ? "border-amber-300" : "border-border"} ${item.active ? "" : "opacity-70"}`}>
      <div className="flex items-start justify-between gap-3 p-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{item.name}</p>
          {item.note && <p className="text-xs text-muted">{item.note}</p>}
          {low && <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Low · reorder at {fmt(item.reorderLevel!)}</span>}
        </div>
        <p className="shrink-0 text-right text-2xl font-bold tabular-nums text-brand">
          {fmt(item.quantity)} <span className="text-sm font-normal text-muted">{item.unit}</span>
        </p>
      </div>

      {item.active && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" inputMode="decimal" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Qty" aria-label={`${item.name} quantity`} className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
            <button type="button" disabled={pending || !amount} onClick={() => run(() => moveConsumable(item.id, "RECEIVED", amount, note), clear)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">+ Received</button>
            <button type="button" disabled={pending || !amount} onClick={() => run(() => moveConsumable(item.id, "USED", amount, note), clear)} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-40">− Used</button>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs">
        <details className="min-w-0 flex-1">
          <summary className="cursor-pointer text-muted">History</summary>
          <ul className="mt-1 space-y-0.5 text-muted">
            {item.history.length === 0 ? <li>No changes yet.</li> : item.history.map((h) => <li key={h.id}>{h.when} · {h.text}</li>)}
          </ul>
        </details>
        <button type="button" onClick={() => setPanel((v) => !v)} className="text-brand underline">Edit</button>
        <button type="button" disabled={pending} onClick={() => run(() => setConsumableActive(item.id, !item.active))} className="text-brand underline disabled:opacity-60">{item.active ? "Remove" : "Put back"}</button>
      </div>
      {panel && <EditPanel item={item} onDone={() => setPanel(false)} />}
    </li>
  );
}

function EditPanel({ item, onDone }: { item: ConsumableRow; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [count, setCount] = useState("");
  return (
    <div className="space-y-3 border-t border-border p-3">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const get = (k: string) => String(f.get(k) ?? "");
          start(async () => {
            const res = await updateConsumable(item.id, { name: get("name"), unit: get("unit"), note: get("note"), reorderLevel: get("reorderLevel") });
            if (res.ok) onDone(); else setError(res.error);
          });
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="text-sm font-medium">Name</span><input name="name" defaultValue={item.name} className={input} /></label>
          <label className="block"><span className="text-sm font-medium">Unit</span><input name="unit" list="consumable-units" defaultValue={item.unit} className={input} /></label>
          <label className="block"><span className="text-sm font-medium">Reorder at</span><input name="reorderLevel" type="number" inputMode="decimal" step="0.01" min={0} defaultValue={item.reorderLevel ?? ""} className={input} /></label>
          <label className="block"><span className="text-sm font-medium">Note</span><input name="note" defaultValue={item.note} className={input} /></label>
        </div>
        <div className="flex items-center gap-3">
          <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
          {error && <span className="text-sm text-red-700">{error}</span>}
        </div>
      </form>
      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-background p-2">
        <label className="block">
          <span className="text-xs text-muted">Counted again — set the quantity to</span>
          <input type="number" inputMode="decimal" step="0.01" min={0} value={count} onChange={(e) => setCount(e.target.value)} className="mt-1 block w-28 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm" />
        </label>
        <button
          type="button"
          disabled={pending || count === ""}
          onClick={() => start(async () => { const res = await moveConsumable(item.id, "SET", count, ""); if (res.ok) { setCount(""); onDone(); } else setError(res.error); })}
          className="rounded-lg border border-brand px-3 py-1.5 text-sm font-medium text-brand disabled:opacity-40"
        >
          Set count
        </button>
      </div>
    </div>
  );
}

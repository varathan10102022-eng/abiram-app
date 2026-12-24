"use client";

import { useState, useTransition } from "react";
import { smallPhoto } from "@/lib/photo-small";
import type { CountCategory } from "@/lib/stock-count-list";
import type { StockRow } from "@/lib/stock-sheet";
import { changeSku, countItem } from "./actions";
import { FinishCountButton } from "./buttons";

export type Counted = Record<string, { quantity: number; adjustment: number }>; // by variant id

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const NOT_SAVED = "Not saved. Check the internet and tap again.";

/** Counting on the phone: one category at a time, one card per colour / size, each saved on its own. */
export function CountList({ countId, branchId, categories, counted, firstCategory }: { countId: string; branchId: string; categories: CountCategory[]; counted: Counted; firstCategory: string }) {
  const [categoryId, setCategoryId] = useState(categories.some((c) => c.id === firstCategory) ? firstCategory : (categories[0]?.id ?? ""));
  const [onlyLeft, setOnlyLeft] = useState(false);
  const [q, setQ] = useState("");

  const rowsOf = (c: CountCategory) => c.subs.flatMap((s) => s.rows);
  const doneIn = (rows: StockRow[]) => rows.filter((r) => counted[r.variantId]).length;
  const all = categories.flatMap(rowsOf);
  const done = doneIn(all);
  const left = all.length - done;
  const search = plain(q);

  // Searching looks through every category; otherwise only the chosen one.
  const shown = categories
    .filter((c) => search || c.id === categoryId)
    .map((c) => ({
      ...c,
      subs: c.subs
        .map((s) => ({
          ...s,
          rows: s.rows.filter((r) => (search ? plain(`${r.name} ${r.sku} ${r.colorName}`).includes(search) : !onlyLeft || !counted[r.variantId])),
        }))
        .filter((s) => s.rows.length > 0),
    }))
    .filter((c) => c.subs.length > 0);
  const nextCategory = categories.find((c) => c.id !== categoryId && doneIn(rowsOf(c)) < c.total);

  function choose(id: string) {
    setCategoryId(id);
    setQ("");
    // Kept in the address, so a reload comes back to the same category.
    window.history.replaceState(null, "", `?branch=${branchId}&category=${id}`);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <div>
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-semibold tabular-nums">{done} of {all.length} counted</span>
            <span className="text-sm text-muted">{left ? `${left} left` : "All done"}</span>
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200" aria-hidden>
            <div className="h-full bg-emerald-600" style={{ width: `${all.length ? (done / all.length) * 100 : 0}%` }} />
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Category</span>
          <select value={categoryId} onChange={(e) => choose(e.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-surface px-3 text-base">
            {categories.map((c) => {
              const n = doneIn(rowsOf(c));
              return <option key={c.id} value={c.id}>{`${n === c.total ? "✓ " : ""}${c.name} (${n} of ${c.total})`}</option>;
            })}
          </select>
        </label>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or SKU"
          aria-label="Search name or SKU in every category"
          className="min-h-12 w-full rounded-lg border border-border bg-surface px-3 text-base"
        />
        {!search && (
          <label className="flex min-h-10 items-center gap-3 text-base">
            <input type="checkbox" checked={onlyLeft} onChange={(e) => setOnlyLeft(e.target.checked)} className="h-5 w-5 accent-brand" />
            Show only not counted
          </label>
        )}
      </section>

      {shown.map((c) => (
        <section key={c.id} className="space-y-3">
          <h2 className="text-lg font-semibold">{c.name}</h2>
          {c.subs.map((s) => (
            <div key={s.name} className="space-y-2">
              {s.name && <h3 className="text-sm font-semibold text-muted">{s.name}</h3>}
              <ul className="space-y-2">
                {s.rows.map((r) => (
                  <CountCard key={r.variantId} countId={countId} row={r} counted={counted[r.variantId]} />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      {shown.length === 0 && (
        <p className="rounded-xl border border-border bg-surface p-5 text-base text-muted">
          {search ? "No product matches this search." : "Everything in this category is counted."}
        </p>
      )}

      {!search && nextCategory && (
        <button type="button" onClick={() => choose(nextCategory.id)} className="min-h-12 w-full rounded-lg bg-brand px-4 py-3 text-base font-semibold text-white hover:bg-brand-strong">
          Next: {nextCategory.name} →
        </button>
      )}
      <FinishCountButton countId={countId} left={left} />
    </div>
  );
}

function CountCard({ countId, row, counted }: { countId: string; row: StockRow; counted?: Counted[string] }) {
  const system = row.total;
  const [value, setValue] = useState(String(system));
  // The system quantity moved (saved, or sold meanwhile): start again from the new number.
  const [lastSystem, setLastSystem] = useState(system);
  if (system !== lastSystem) {
    setLastSystem(system);
    setValue(String(system));
  }
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const n = /^\d{1,6}$/.test(value) ? Number(value) : null;
  const locked = Boolean(counted) && !changing;

  function save() {
    if (n === null) return setError("Enter how many pieces you found.");
    setError("");
    start(async () => {
      try {
        const res = await countItem({ countId, variantId: row.variantId, expected: system, quantity: n });
        if (res.ok) setChanging(false);
        else setError(res.error);
      } catch {
        setError(NOT_SAVED);
      }
    });
  }

  const step = "h-12 w-12 shrink-0 rounded-lg border border-border bg-surface text-2xl leading-none hover:bg-brand-soft disabled:opacity-40";
  return (
    <li className={`rounded-xl border p-3 ${locked ? "border-emerald-300 bg-emerald-50/60" : "border-border bg-surface"}`}>
      <div className="flex gap-3">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
          {row.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
            <img src={smallPhoto(row.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-snug">{row.name}</p>
          {row.colorName !== "Standard" && <p className="text-sm text-muted">{row.colorName}</p>}
          <SkuEditor row={row} />
          {row.availability === "NOT_AVAILABLE" && <p className="text-xs text-muted">Hidden from the store</p>}
          <p className="mt-1 text-sm">
            In system: <b className="tabular-nums">{system}</b>
          </p>
        </div>
      </div>

      {locked ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="font-medium text-emerald-800">
            ✓ Counted {counted!.quantity}
            {counted!.adjustment !== 0 && <span className="font-normal"> (was {counted!.quantity - counted!.adjustment})</span>}
          </p>
          <button type="button" onClick={() => setChanging(true)} className="min-h-11 rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-brand-soft">
            Change
          </button>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2">
          <button type="button" aria-label={`One less ${row.name}`} disabled={pending || !n} onClick={() => setValue((v) => String(Math.max(0, Number(v) - 1)))} className={step}>−</button>
          <input
            inputMode="numeric"
            aria-label={`Pieces found of ${row.name}, ${row.sku}`}
            value={value}
            disabled={pending}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-12 w-14 shrink-0 rounded-lg border border-border bg-surface text-center text-xl font-semibold tabular-nums"
          />
          <button type="button" aria-label={`One more ${row.name}`} disabled={pending} onClick={() => setValue((v) => String(Number(v) + 1))} className={step}>+</button>
          <button
            type="button"
            disabled={pending || n === null}
            onClick={save}
            className={`h-12 min-w-0 flex-1 rounded-lg px-2 text-base font-semibold text-white disabled:opacity-60 ${n === system || n === null ? "bg-emerald-700 hover:bg-emerald-800" : "bg-brand hover:bg-brand-strong"}`}
          >
            {pending ? "Saving…" : n === system || n === null ? "✓ Correct" : `Save ${n}`}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </li>
  );
}

/** The SKU, tapped to change it. One SKU per product: every colour and size of it changes together. */
function SkuEditor({ row }: { row: StockRow }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(row.productSku);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(row.productSku);
          setError("");
          setOpen(true);
        }}
        className="-ml-1 min-h-9 rounded px-1 text-left text-sm text-brand hover:bg-brand-soft"
      >
        <span className="font-mono">{row.sku}</span> <span className="whitespace-nowrap">✎ Edit</span>
      </button>
    );
  }
  return (
    <form
      className="my-1 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        start(async () => {
          try {
            const res = await changeSku(row.productId, value);
            if (res.ok) setOpen(false);
            else setError(res.error);
          } catch {
            setError(NOT_SAVED);
          }
        });
      }}
    >
      <input
        autoFocus
        aria-label={`New SKU for ${row.name}`}
        value={value}
        maxLength={24}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        disabled={pending}
        onChange={(e) => setValue(e.target.value.toUpperCase())}
        className="h-11 w-full rounded-lg border border-border bg-surface px-2 font-mono text-base"
      />
      <span className="flex gap-2">
        <button disabled={pending || !value.trim()} className="min-h-11 rounded-lg bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Saving…" : "Save SKU"}
        </button>
        <button type="button" disabled={pending} onClick={() => setOpen(false)} className="min-h-11 rounded-lg border border-border px-3 text-sm hover:bg-brand-soft">
          Cancel
        </button>
      </span>
      {error && <span role="alert" className="block text-sm text-red-700">{error}</span>}
    </form>
  );
}

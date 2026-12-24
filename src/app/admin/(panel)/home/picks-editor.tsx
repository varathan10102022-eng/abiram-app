"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useMemo, useState, useTransition } from "react";
import type { HomeSection } from "@prisma/client";
import { formatINR } from "@/lib/format";
import { ITEM_COUNTS, type HomeBlockSettings } from "@/lib/home-blocks-info";
import { addHomePick, moveHomePick, removeHomePick, saveHomeBlock } from "./actions";

export type PickOption = { id: string; name: string; sku: string; category: string; price: number; imageUrl: string | null };

export function PicksEditor({
  section,
  block,
  auto,
  picks,
  catalog,
}: {
  section: HomeSection;
  block: HomeBlockSettings;
  auto: string;
  picks: { id: string; productId: string }[];
  catalog: PickOption[];
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog]);
  const chosen = new Set(picks.map((p) => p.productId));
  const term = q.trim().toLowerCase();
  const results = term
    ? catalog.filter((p) => !chosen.has(p.id) && `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(term)).slice(0, 12)
    : [];

  const HOME_ROW = block.itemCount;
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error);
    });

  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold">{block.title}</h2>
      <p className="text-sm text-muted">
        {block.autoFill
          ? picks.length === 0
            ? `Automatic now: ${auto}.`
            : `${picks.length} chosen. Any gaps are filled with ${auto}.`
          : picks.length === 0
            ? "Only your list shows — add products, or this row stays hidden."
            : `Only your list shows: ${picks.length} product${picks.length === 1 ? "" : "s"}.`}
        {!block.visible && <span className="text-amber-800"> This row is hidden on the home page (Layout & text).</span>}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-brand-soft/50 p-3 text-sm">
        <label className="flex items-center gap-2">
          On the home page
          <select
            value={block.itemCount}
            disabled={pending}
            onChange={(e) => run(() => saveHomeBlock(section, { itemCount: Number(e.target.value) }).then((r) => (r.ok ? r : { ok: false as const, error: r.error })))}
            className="rounded-md border border-border bg-surface px-2 py-1"
          >
            {ITEM_COUNTS.map((n) => <option key={n} value={n}>{n} products</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!block.autoFill}
            disabled={pending}
            onChange={(e) => run(() => saveHomeBlock(section, { autoFill: !e.target.checked }).then((r) => (r.ok ? r : { ok: false as const, error: r.error })))}
            className="h-4 w-4 accent-[var(--color-brand)]"
          />
          Only show my list (no automatic products)
        </label>
      </div>

      <ol className={`mt-4 space-y-2 ${pending ? "opacity-60" : ""}`}>
        {picks.map((pick, i) => {
          const p = byId.get(pick.productId);
          return (
            <li key={pick.id} className="flex items-center gap-3 rounded-lg border border-border p-2">
              <span className={`w-6 text-center text-sm font-semibold ${i < HOME_ROW ? "text-brand" : "text-muted"}`}>{i + 1}</span>
              <Thumb url={p?.imageUrl ?? null} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p?.name ?? "Not on the website any more"}</span>
                <span className="block text-xs text-muted">
                  {p ? `${p.category} · ${formatINR(p.price)}` : "Hidden from the home page"}
                  {i < HOME_ROW ? " · on home page" : " · in View more"}
                </span>
              </span>
              <span className="flex shrink-0 gap-1">
                <IconButton label="Move up" disabled={pending || i === 0} onClick={() => run(() => moveHomePick(pick.id, -1))}>↑</IconButton>
                <IconButton label="Move down" disabled={pending || i === picks.length - 1} onClick={() => run(() => moveHomePick(pick.id, 1))}>↓</IconButton>
                <IconButton label="Remove" disabled={pending} onClick={() => run(() => removeHomePick(pick.id))}>✕</IconButton>
              </span>
            </li>
          );
        })}
      </ol>

      <label className="mt-4 block">
        <span className="text-sm font-medium">Add a product</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, code or category…"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
      </label>
      {term && results.length === 0 && <p className="mt-2 text-sm text-muted">No products match.</p>}
      {results.length > 0 && (
        <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => addHomePick(section, p.id))}
                className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-brand-soft disabled:opacity-60"
              >
                <Thumb url={p.imageUrl} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  <span className="block text-xs text-muted">{p.sku} · {p.category} · {formatINR(p.price)}</span>
                </span>
                <span className="shrink-0 text-sm font-medium text-brand">+ Add</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}

function Thumb({ url }: { url: string | null }) {
  return (
    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-md bg-brand-soft">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
        <img src={smallPhoto(url)} alt="" className="h-full w-full object-cover" />
      )}
    </span>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-sm hover:bg-brand-soft disabled:opacity-30"
    >
      {children}
    </button>
  );
}

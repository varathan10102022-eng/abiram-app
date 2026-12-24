"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BLOCK_INFO, type HomeBlockSettings } from "@/lib/home-blocks-info";
import { moveHomeBlock, resetHomeBlockText, saveHomeBlock } from "./actions";

/** Home page blocks: show / hide, order, and their headings and buttons. */
export function LayoutEditor({ blocks }: { blocks: HomeBlockSettings[] }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Could not save.");
    });

  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-muted">Top to bottom, as on the home page. Hidden blocks stay saved — show them again any time.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <ol className={`space-y-3 ${pending ? "opacity-70" : ""}`}>
        {blocks.map((b, i) => {
          const info = BLOCK_INFO[b.key];
          const editable = info.title || info.subtitle || info.button;
          return (
            <li key={b.key} className={`rounded-xl border bg-surface ${b.visible ? "border-border" : "border-dashed border-border opacity-70"}`}>
              <div className="flex flex-wrap items-center gap-3 p-4">
                <span className="w-6 text-center text-sm font-semibold text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {info.label}
                    {!b.visible && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Hidden</span>}
                  </p>
                  <p className="truncate text-xs text-muted">{info.title && b.title ? `“${b.title}”` : info.hint}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Small label="Move up" disabled={pending || i === 0} onClick={() => run(() => moveHomeBlock(b.key, -1))}>↑</Small>
                  <Small label="Move down" disabled={pending || i === blocks.length - 1} onClick={() => run(() => moveHomeBlock(b.key, 1))}>↓</Small>
                  <label className="ml-2 flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={b.visible}
                      disabled={pending}
                      onChange={(e) => run(() => saveHomeBlock(b.key, { visible: e.target.checked }))}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                    Show
                  </label>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => setOpen(open === b.key ? null : b.key)}
                      aria-expanded={open === b.key}
                      className="ml-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-brand-soft"
                    >
                      {open === b.key ? "Close" : "Edit text"}
                    </button>
                  )}
                  {b.key === "HERO" && (
                    <Link href="/admin/home?tab=banners" className="ml-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-brand-soft">Edit banners</Link>
                  )}
                </div>
              </div>
              {open === b.key && <TextForm block={b} onDone={() => setOpen(null)} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TextForm({ block: b, onDone }: { block: HomeBlockSettings; onDone: () => void }) {
  const info = BLOCK_INFO[b.key];
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="text-xs text-red-700">{fields[k]}</span>;

  return (
    <form
      noValidate
      className="space-y-3 border-t border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await saveHomeBlock(b.key, {
            ...(info.title ? { title: get("title") } : {}),
            ...(info.subtitle ? { subtitle: get("subtitle") } : {}),
            ...(info.button ? { buttonText: get("buttonText") } : {}),
          });
          if (res.ok) onDone();
          else setFields(res.fields ?? { title: res.error });
        });
      }}
    >
      {info.title && (
        <label className="block">
          <span className="text-sm font-medium">Heading</span>
          <input name="title" defaultValue={b.title} maxLength={80} className={box("title")} />
          {err("title")}
        </label>
      )}
      {info.subtitle && (
        <label className="block">
          <span className="text-sm font-medium">Line under the heading <span className="font-normal text-muted">(optional)</span></span>
          <input name="subtitle" defaultValue={b.subtitle} maxLength={160} className={box("subtitle")} />
          {err("subtitle")}
        </label>
      )}
      {info.button && (
        <label className="block">
          <span className="text-sm font-medium">Button text <span className="font-normal text-muted">({b.key === "BROWSE" ? "empty = “Browse all furniture”" : "empty = no button"})</span></span>
          <input name="buttonText" defaultValue={b.buttonText} maxLength={30} className={box("buttonText")} />
          {err("buttonText")}
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await resetHomeBlockText(b.key);
              if (res.ok) onDone();
            })
          }
          className="text-sm text-muted underline hover:text-foreground"
        >
          Back to original text
        </button>
      </div>
    </form>
  );
}

function Small({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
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

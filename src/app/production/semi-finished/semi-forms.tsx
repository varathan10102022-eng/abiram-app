"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useEffect, useRef, useState, useTransition } from "react";
import { uploadPhoto } from "@/lib/upload-client";
import { addSemiItem, adjustSemi, convertSemi, searchVariants, setSemiActive, updateSemiItem, type VariantHit } from "./actions";

const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/** Photo picker: uploads at once and shows the result. */
function PhotoField({ url, onChange }: { url: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="text-sm font-medium">Photo <span className="font-normal text-muted">(to recognise it)</span></span>
      <div className="mt-1 flex items-center gap-3">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={smallPhoto(url)} alt="" className="h-20 w-20 rounded-lg object-cover" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted">No photo</span>
        )}
        <div className="space-y-1">
          <button type="button" disabled={busy} onClick={() => file.current?.click()} className="rounded-lg border border-brand px-3 py-1.5 text-sm font-medium text-brand disabled:opacity-60">
            {busy ? "Uploading…" : url ? "Change photo" : "+ Add photo"}
          </button>
          {url && (
            <button type="button" onClick={() => onChange("")} className="block text-xs text-muted underline">
              Remove
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            setError("");
            try {
              onChange((await uploadPhoto(f)).url);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Upload failed.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** A new semi-finished item. */
export function NewSemiForm() {
  const [pending, start] = useTransition();
  const [photo, setPhoto] = useState("");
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
          const res = await addSemiItem({ name: get("name"), note: get("note"), imageUrl: photo, quantity: get("quantity") });
          if (res.ok) {
            setError("");
            setMessage(res.message ?? "Added.");
            setPhoto("");
            form.reset();
          } else {
            setMessage("");
            setError(res.error);
          }
        });
      }}
      className="grid gap-3"
    >
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" autoComplete="off" placeholder="e.g. Cot frame, unpolished" className={input} />
      </label>
      <PhotoField url={photo} onChange={setPhoto} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">Pieces made so far</span>
          <input name="quantity" type="number" inputMode="numeric" min={0} defaultValue={0} className={input} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
          <input name="note" autoComplete="off" placeholder="e.g. waiting for polish" className={input} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : "Add item"}
        </button>
        {message && <span className="text-sm text-green-700">{message}</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </form>
  );
}

export type SemiCardData = {
  id: string;
  name: string;
  note: string;
  imageUrl: string;
  quantity: number;
  active: boolean;
  history: { id: string; text: string; when: string }[];
};

/** One item: count, add / take off pieces, convert to stock, edit. */
export function SemiCard({ item, branches }: { item: SemiCardData; branches: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [panel, setPanel] = useState<"" | "convert" | "edit">("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [count, setCount] = useState("1");

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      setError(res.ok ? "" : (res.error ?? "Something went wrong."));
      setMessage(res.ok ? (res.message ?? "") : "");
    });

  return (
    <li className={`rounded-xl border border-border bg-surface ${item.active ? "" : "opacity-70"}`}>
      <div className="flex gap-3 p-3">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={smallPhoto(item.imageUrl)} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-background text-xs text-muted">No photo</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{item.name}</p>
          {item.note && <p className="text-xs text-muted">{item.note}</p>}
          <p className="mt-1 text-3xl font-bold tabular-nums text-brand">
            {item.quantity} <span className="text-sm font-normal text-muted">piece{item.quantity === 1 ? "" : "s"}</span>
          </p>
        </div>
      </div>

      {item.active && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              aria-label="Pieces"
              className="w-20 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
            />
            <button type="button" disabled={pending} onClick={() => run(() => adjustSemi(item.id, Number(count), "More made"))} className="rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
              + Add
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => adjustSemi(item.id, -Number(count), "Used / written off"))} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-60">
              − Take off
            </button>
            <button
              type="button"
              disabled={item.quantity === 0}
              onClick={() => setPanel(panel === "convert" ? "" : "convert")}
              className="ml-auto rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              Convert to stock
            </button>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
          {message && <p className="text-xs text-green-700">{message}</p>}
        </div>
      )}

      {panel === "convert" && <ConvertPanel item={item} branches={branches} onDone={(m) => { setPanel(""); setMessage(m); setError(""); }} />}
      {panel === "edit" && <EditPanel item={item} onDone={() => setPanel("")} />}

      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs">
        <details className="min-w-0 flex-1">
          <summary className="cursor-pointer text-muted">History</summary>
          <ul className="mt-1 space-y-0.5 text-muted">
            {item.history.length === 0 ? <li>No changes yet.</li> : item.history.map((h) => <li key={h.id}>{h.when} · {h.text}</li>)}
          </ul>
        </details>
        <button type="button" onClick={() => setPanel(panel === "edit" ? "" : "edit")} className="text-brand underline">Edit</button>
        <button type="button" disabled={pending} onClick={() => run(() => setSemiActive(item.id, !item.active))} className="text-brand underline disabled:opacity-60">
          {item.active ? "Remove from list" : "Put back"}
        </button>
      </div>
    </li>
  );
}

function EditPanel({ item, onDone }: { item: SemiCardData; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [photo, setPhoto] = useState(item.imageUrl);
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-3 border-t border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const res = await updateSemiItem(item.id, { name: String(f.get("name") ?? ""), note: String(f.get("note") ?? ""), imageUrl: photo });
          if (res.ok) onDone();
          else setError(res.error);
        });
      }}
    >
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" defaultValue={item.name} className={input} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Note</span>
        <input name="note" defaultValue={item.note} className={input} />
      </label>
      <PhotoField url={photo} onChange={setPhoto} />
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </form>
  );
}

/** Pick the product it becomes, the showroom and how many. */
function ConvertPanel({ item, branches, onDone }: { item: SemiCardData; branches: { id: string; name: string }[]; onDone: (message: string) => void }) {
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [chosen, setChosen] = useState<VariantHit | null>(null);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [qty, setQty] = useState(String(item.quantity));
  const [error, setError] = useState("");

  // Search as they type (after a short pause).
  useEffect(() => {
    if (chosen || q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const found = await searchVariants(q);
      if (live) setHits(found);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, chosen]);

  return (
    <div className="space-y-3 border-t border-border bg-emerald-50/50 p-3">
      <p className="text-sm font-medium">Convert to normal stock</p>
      <div>
        <span className="text-xs text-muted">The finished product (search by name or SKU)</span>
        {chosen ? (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-surface px-3 py-2 text-sm">
            <span className="min-w-0 truncate">{chosen.label} <span className="font-mono text-xs text-muted">{chosen.sku}</span></span>
            <button type="button" onClick={() => { setChosen(null); setHits([]); setQ(""); }} className="shrink-0 text-xs text-brand underline">Change</button>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Teak cot or COT-0015" className={input} />
            {hits.length > 0 && (
              <ul className="mt-1 max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface text-sm">
                {hits.map((h) => (
                  <li key={h.variantId}>
                    <button type="button" onClick={() => setChosen(h)} className="block w-full px-3 py-2 text-left hover:bg-brand-soft">
                      {h.label} <span className="font-mono text-xs text-muted">{h.sku}</span>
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
          <span className="text-xs text-muted">Showroom that receives them</span>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={input}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-muted">Pieces (up to {item.quantity})</span>
          <input type="number" inputMode="numeric" min={1} max={item.quantity} value={qty} onChange={(e) => setQty(e.target.value)} className={input} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !chosen}
          onClick={() =>
            start(async () => {
              const res = await convertSemi({ id: item.id, variantId: chosen!.variantId, branchId, quantity: qty });
              if (res.ok) onDone(res.message ?? "Converted.");
              else setError(res.error);
            })
          }
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Adding…" : "Add to stock"}
        </button>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </div>
  );
}

"use client";

import { uploadPhoto } from "@/lib/upload-client";
import { useRef, useState, useTransition } from "react";
import { deleteOffer, moveOffer, saveOffer, type OfferInput } from "./actions";

export type OfferRow = OfferInput & { state: "live" | "scheduled" | "ended" | "off" };

const STATE: Record<OfferRow["state"], { label: string; tone: string }> = {
  live: { label: "Showing now", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  scheduled: { label: "Scheduled", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  ended: { label: "Ended", tone: "bg-gray-50 text-gray-600 ring-gray-200" },
  off: { label: "Turned off", tone: "bg-gray-50 text-gray-600 ring-gray-200" },
};

const EMPTY: OfferInput = { id: "", title: "", subtitle: "", buttonText: "", linkUrl: "", imageUrl: "", startsOn: "", endsOn: "", isActive: true };

/** The sliding offer banners at the top of the home page. */
export function OffersEditor({ offers }: { offers: OfferRow[] }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<string | null>(offers.length === 0 ? "new" : null);
  const [error, setError] = useState("");
  const live = offers.filter((o) => o.state === "live").length;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Could not save.");
    });

  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-muted">
        {live} banner{live === 1 ? "" : "s"} showing now, in this order. Without a photo, a banner borrows a product photo. Wide photos
        (landscape) look best.
      </p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <ol className={`space-y-3 ${pending ? "opacity-70" : ""}`}>
        {offers.map((o, i) => (
          <li key={o.id} className="rounded-xl border border-border bg-surface">
            <div className="flex flex-wrap items-center gap-3 p-3">
              <div className="h-14 w-24 shrink-0 overflow-hidden rounded-md bg-brand">
                {o.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                  <img src={o.imageUrl} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{o.title}</p>
                <p className="text-xs text-muted">
                  <span className={`rounded-full px-2 py-0.5 ring-1 ring-inset ${STATE[o.state].tone}`}>{STATE[o.state].label}</span>
                  {(o.startsOn || o.endsOn) && <span className="ml-2">{o.startsOn || "now"} → {o.endsOn || "no end"}</span>}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Small label="Move up" disabled={pending || i === 0} onClick={() => run(() => moveOffer(o.id, -1))}>↑</Small>
                <Small label="Move down" disabled={pending || i === offers.length - 1} onClick={() => run(() => moveOffer(o.id, 1))}>↓</Small>
                <button
                  type="button"
                  onClick={() => setOpen(open === o.id ? null : o.id)}
                  aria-expanded={open === o.id}
                  className="ml-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-brand-soft"
                >
                  {open === o.id ? "Close" : "Edit"}
                </button>
              </div>
            </div>
            {open === o.id && (
              <OfferForm
                offer={o}
                onDone={() => setOpen(null)}
                onDelete={() => {
                  if (confirm(`Delete the banner “${o.title}”? This can't be undone.`)) run(() => deleteOffer(o.id));
                }}
              />
            )}
          </li>
        ))}
      </ol>
      {open === "new" ? (
        <div className="rounded-xl border border-brand/40 bg-surface">
          <p className="px-4 pt-4 font-medium">New banner</p>
          <OfferForm offer={EMPTY} onDone={() => setOpen(null)} />
        </div>
      ) : (
        <button type="button" onClick={() => setOpen("new")} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
          + Add banner
        </button>
      )}
    </div>
  );
}

function OfferForm({ offer, onDone, onDelete }: { offer: OfferInput; onDone: () => void; onDelete?: () => void }) {
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [image, setImage] = useState(offer.imageUrl);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="text-xs text-red-700">{fields[k]}</span>;

  async function upload(f: File) {
    setUploading(true);
    setFields((x) => ({ ...x, imageUrl: "" }));
    try {
      const data = await uploadPhoto(f);
      setImage(data.url);
    } catch (e) {
      setFields((x) => ({ ...x, imageUrl: e instanceof Error ? e.message : "Upload failed." }));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }

  return (
    <form
      noValidate
      className="grid gap-3 border-t border-border p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const res = await saveOffer({
            id: offer.id,
            title: get("title"),
            subtitle: get("subtitle"),
            buttonText: get("buttonText"),
            linkUrl: get("linkUrl"),
            imageUrl: image,
            startsOn: get("startsOn"),
            endsOn: get("endsOn"),
            isActive: f.get("isActive") === "on",
          });
          if (res.ok) onDone();
          else setFields(res.fields ?? { title: res.error });
        });
      }}
    >
      <div className="sm:col-span-2">
        <span className="text-sm font-medium">Photo</span>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <div className="h-20 w-36 overflow-hidden rounded-lg border border-border bg-brand">
            {image && (
              // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
              <img src={image} alt="" className="h-full w-full object-cover" />
            )}
          </div>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button type="button" disabled={uploading} onClick={() => file.current?.click()} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft disabled:opacity-60">
            {uploading ? "Uploading…" : image ? "Change photo" : "Upload photo"}
          </button>
          {image && (
            <button type="button" onClick={() => setImage("")} className="text-sm text-muted underline hover:text-foreground">
              Remove photo
            </button>
          )}
        </div>
        {err("imageUrl")}
      </div>
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">Headline</span>
        <input name="title" defaultValue={offer.title} maxLength={80} placeholder="Pongal Sale — up to 30% off" className={box("title")} />
        {err("title")}
      </label>
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">Line under it <span className="font-normal text-muted">(optional)</span></span>
        <input name="subtitle" defaultValue={offer.subtitle} maxLength={160} placeholder="On teak cots and dining sets, both showrooms" className={box("subtitle")} />
        {err("subtitle")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Button text <span className="font-normal text-muted">(optional)</span></span>
        <input name="buttonText" defaultValue={offer.buttonText} maxLength={30} placeholder="Shop cots" className={box("buttonText")} />
        {err("buttonText")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Button opens <span className="font-normal text-muted">(optional)</span></span>
        <input name="linkUrl" defaultValue={offer.linkUrl} maxLength={300} placeholder="/shop?category=cots" className={box("linkUrl")} />
        {err("linkUrl")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Starts <span className="font-normal text-muted">(empty = now)</span></span>
        <input type="date" name="startsOn" defaultValue={offer.startsOn} className={box("startsOn")} />
        {err("startsOn")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Ends <span className="font-normal text-muted">(last day; empty = no end)</span></span>
        <input type="date" name="endsOn" defaultValue={offer.endsOn} className={box("endsOn")} />
        {err("endsOn")}
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="isActive" defaultChecked={offer.isActive} className="h-4 w-4 accent-[var(--color-brand)]" />
        Show this banner
      </label>
      <p className="text-xs text-muted sm:col-span-2">
        Tip: leave “Button opens” empty and the site picks the right category when your headline names one (e.g. “cots”).
      </p>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={pending || uploading} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Saving…" : offer.id ? "Save" : "Add banner"}
        </button>
        <button type="button" onClick={onDone} className="text-sm text-muted underline hover:text-foreground">Cancel</button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="ml-auto text-sm text-red-700 underline">Delete banner</button>
        )}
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

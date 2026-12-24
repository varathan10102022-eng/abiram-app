"use client";

import { smallPhoto } from "@/lib/photo-small";
import { uploadPhoto } from "@/lib/upload-client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { setCategoryImage } from "./actions";

type Props = {
  category: { id: string; name: string; count: number; imageUrl: string | null };
  automatic: string | null; // what the card shows when no photo is chosen
  options: { url: string; name: string }[];
  children?: ReactNode;
};

export function CategoryPhotoCard({ category: c, automatic, options, children }: Props) {
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = c.imageUrl ?? automatic;
  const busy = pending || uploading;

  function save(url: string | null) {
    setError("");
    setSaved(false);
    start(async () => {
      const res = await setCategoryImage(c.id, url);
      if (res.ok) {
        setSaved(true);
        setPicking(false);
      } else setError(res.error);
    });
  }

  async function upload(f: File) {
    setError("");
    setSaved(false);
    setUploading(true);
    try {
      const data = await uploadPhoto(f);
      save(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex gap-4">
        <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-lg border border-border bg-white">
          {shown && (
            // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
            <img src={smallPhoto(shown)} alt="" className={`h-full w-full object-cover ${busy ? "opacity-40" : ""}`} />
          )}
          {busy && <span className="absolute inset-0 flex items-center justify-center text-xs font-medium">Saving…</span>}
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold">{c.name}</h3>
          <p className="text-xs text-muted">{c.count} product{c.count === 1 ? "" : "s"} on the website</p>
          <p className="text-xs">
            {c.imageUrl ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800 ring-1 ring-emerald-200">Your photo</span>
            ) : (
              <span className="rounded-full bg-gray-50 px-2 py-0.5 text-gray-700 ring-1 ring-gray-200">Automatic — newest product</span>
            )}
          </p>
          {c.count === 0 && <p className="text-xs text-amber-800">Hidden on the website until it has products.</p>}
          {saved && <p className="text-xs text-emerald-700">✓ Saved</p>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => file.current?.click()}
          className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60"
        >
          Upload photo
        </button>
        {options.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setPicking((v) => !v)}
            aria-expanded={picking}
            className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft disabled:opacity-60"
          >
            {picking ? "Close" : "Choose from products"}
          </button>
        )}
        {c.imageUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save(null)}
            className="rounded-lg px-3 py-2 text-sm text-muted underline hover:text-foreground disabled:opacity-60"
          >
            Use automatic
          </button>
        )}
      </div>

      {picking && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {options.map((o) => (
            <button
              key={o.url}
              type="button"
              disabled={busy}
              onClick={() => save(o.url)}
              title={o.name}
              aria-label={`Use photo of ${o.name}`}
              className={`aspect-square overflow-hidden rounded-lg border-2 bg-white hover:border-brand ${o.url === shown ? "border-brand" : "border-transparent"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- photos served from /media */}
              <img src={smallPhoto(o.url)} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {children}
    </article>
  );
}

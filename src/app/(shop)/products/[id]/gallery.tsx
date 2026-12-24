"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useState } from "react";

export function Gallery({ photos, name, start = 0 }: { photos: { id: string; url: string }[]; name: string; start?: number }) {
  const [active, setActive] = useState(start);
  const current = photos[active] ?? photos[0];
  return (
    <div>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface">
        {current && (
          // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
          <img src={current.url} alt={name} className="h-full w-full object-contain" />
        )}
      </div>
      {photos.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {photos.map((ph, i) => (
            <button
              key={ph.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Photo ${i + 1}`}
              aria-current={i === active}
              className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === active ? "border-brand" : "border-transparent opacity-80 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={smallPhoto(ph.url)} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

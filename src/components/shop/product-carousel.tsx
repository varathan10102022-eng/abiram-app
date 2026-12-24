"use client";

import { Children, useRef, type ReactNode } from "react";

/** A sideways-scrolling row of product cards: swipe on phones, arrow buttons on bigger screens. */
export function ProductCarousel({ children, label }: { children: ReactNode; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  const items = Children.toArray(children);
  const arrow = "absolute top-1/3 z-10 hidden h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-lg shadow-md hover:bg-brand-soft md:flex";
  return (
    <div className="relative" role="region" aria-label={label}>
      {items.length > 3 && (
        <>
          <button type="button" onClick={() => scroll(-1)} aria-label="Previous" className={`${arrow} -left-4`}>‹</button>
          <button type="button" onClick={() => scroll(1)} aria-label="Next" className={`${arrow} -right-4`}>›</button>
        </>
      )}
      <div ref={row} className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {items.map((child, i) => (
          <div key={i} className="w-[70%] max-w-xs shrink-0 snap-start sm:w-[45%] md:w-[calc((100%-3rem)/4)]">
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

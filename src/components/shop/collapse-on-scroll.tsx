"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Phones: folds its content away while scrolling down (more room for the page) and brings it back
 * when scrolling up or near the top. Tablets and computers: always shown.
 */
export function CollapseOnScroll({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let shown = true;
    let quietUntil = 0;
    const set = (show: boolean) => {
      if (show === shown) return;
      shown = show;
      setHidden(!show);
      // Folding the menu makes the page shorter and the browser shifts the scroll position;
      // ignore that jump so the menu doesn't spring straight back.
      quietUntil = performance.now() + 450;
    };
    const onScroll = () => {
      const y = window.scrollY;
      if (performance.now() < quietUntil) {
        last = y;
        return;
      }
      if (window.innerWidth >= 768 || y < 60) set(true);
      else if (y > last + 8) set(false);
      else if (y < last - 8) set(true);
      else return; // tiny moves: keep `last` so slow scrolling still counts
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className={`grid transition-[grid-template-rows] duration-200 ease-out md:grid-rows-[1fr] ${hidden ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}>
      <div className="min-h-0 overflow-hidden" inert={hidden}>{children}</div>
    </div>
  );
}

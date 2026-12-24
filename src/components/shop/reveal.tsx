"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades and slides its content up the first time it scrolls (or is swiped) into view.
 * `index` staggers cards in the same row. The look lives in globals.css (.reveal); without
 * JavaScript, or with "reduce motion" switched on, content simply shows.
 */
export function Reveal({ children, index = 0, className = "" }: { children: ReactNode; index?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.dataset.shown = "";
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.dataset.shown = "";
          io.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${className}`} style={{ "--i": index } as React.CSSProperties}>
      {children}
    </div>
  );
}

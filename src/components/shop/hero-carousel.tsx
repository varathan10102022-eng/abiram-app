"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

export type HeroSlide = {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  href: string;
  cta: string;
  caption?: string; // small text over the photo, e.g. the product shown
};

const AUTO_MS = 5000;

/**
 * Offer banners that slide every 5 seconds. Swipe on phones, arrows / dots on desktop.
 * Pauses while hovered, focused, or when the tab is hidden; stays still for reduced-motion users.
 */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el || count === 0) return;
      const next = (i + count) % count;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    },
    [count],
  );

  // Keep the dots in step with swiping.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) go(index + 1);
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [count, paused, index, go]);

  if (count === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Offers"
      className="relative overflow-hidden rounded-2xl bg-brand"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
            className="grid w-full shrink-0 snap-start md:min-h-[340px] md:grid-cols-2"
          >
            <div className="relative order-1 aspect-[16/10] bg-white md:order-2 md:aspect-auto">
              {s.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                <img
                  src={s.imageUrl}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              {s.caption && (
                <span className="absolute bottom-2 right-2 max-w-[80%] truncate rounded-full bg-black/55 px-2.5 py-1 text-xs text-white">
                  {s.caption}
                </span>
              )}
            </div>
            <div className="order-2 flex flex-col justify-center gap-3 p-6 pb-10 text-white md:order-1 md:p-10">
              <p className="text-xs uppercase tracking-widest text-accent-soft">Offer</p>
              <h2 className="text-2xl font-semibold leading-tight sm:text-3xl md:text-4xl">{s.title}</h2>
              {s.subtitle && <p className="text-white/85 md:text-lg">{s.subtitle}</p>}
              <Link
                href={s.href}
                tabIndex={i === index ? 0 : -1}
                className="mt-2 inline-block self-start rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                {s.cta}
              </Link>
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous offer"
            className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-lg text-brand shadow hover:bg-white md:flex"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next offer"
            className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-lg text-brand shadow hover:bg-white md:flex"
          >
            ›
          </button>
          <div className="absolute bottom-3 left-6 flex gap-2 md:left-10">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show offer ${i + 1}`}
                aria-current={i === index}
                className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

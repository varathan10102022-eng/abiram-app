"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { joinOffers } from "@/app/(shop)/lead-actions";
import { limitMobile } from "@/lib/mobile-input";

const KEY = "fs_offer_popup_v1";
const DELAY_MS = 10_000;
const ASK_AGAIN_DAYS = 3; // after "No thanks"
const SKIP = [/^\/checkout/, /^\/order\//, /^\/cart/]; // don't interrupt someone buying

type Saved = { s: "joined" } | { s: "closed"; at: number };

function read(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
function save(v: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

/**
 * "Unlock offers" pop-up: appears 10 seconds into a visit and collects name, mobile and showroom
 * as a lead for the sales team. Never shown again after joining; after "No thanks", not for 3 days.
 * Add ?popup=1 to any shop URL to show it straight away (for demos).
 */
export function OfferPopup({
  showrooms,
  offer,
}: {
  showrooms: { id: string; name: string }[];
  offer: { title: string; subtitle: string | null } | null;
}) {
  const pathname = usePathname();
  const path = useRef(pathname);
  path.current = pathname;
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const demo = new URLSearchParams(window.location.search).get("popup") === "1";
    const saved = read();
    if (!demo) {
      if (saved?.s === "joined") return;
      if (saved?.s === "closed" && Date.now() - saved.at < ASK_AGAIN_DAYS * 86_400_000) return;
    }
    const t = setTimeout(() => {
      if (!SKIP.some((r) => r.test(path.current))) setOpen(true);
    }, demo ? 800 : DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    nameRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close only reads state setters
  }, [open]);

  function close() {
    if (!done) save({ s: "closed", at: Date.now() });
    setOpen(false);
  }

  function submit(form: HTMLFormElement) {
    const f = new FormData(form);
    setError("");
    start(async () => {
      const res = await joinOffers({
        name: String(f.get("name") ?? ""),
        mobile: String(f.get("mobile") ?? ""),
        branchId: String(f.get("branchId") ?? ""),
        website: String(f.get("website") ?? ""),
      });
      if (res.ok) {
        save({ s: "joined" });
        setDone(res.branch);
        setFields({});
      } else {
        setError(res.error);
        setFields(res.fields ?? {});
      }
    });
  }

  if (!open) return null;
  const input = (k: string) =>
    `w-full rounded-lg border bg-surface px-3 py-2.5 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="offer-popup-title"
        onClick={(e) => e.stopPropagation()}
        className="relative grid max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-surface shadow-xl sm:grid-cols-[2fr_3fr] sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-lg text-foreground shadow hover:bg-white"
        >
          ×
        </button>

        <div className="flex flex-col justify-center gap-2 bg-brand p-6 text-white sm:p-8">
          <p className="text-xs uppercase tracking-widest text-white/70">Members only</p>
          <p className="text-2xl font-semibold leading-tight">{offer?.title ?? "Festival offers"}</p>
          {offer?.subtitle && <p className="text-sm text-white/80">{offer.subtitle}</p>}
          <p className="mt-2 text-sm text-white/80">🛋️ Factory prices · 🚚 Delivery & fitting · 🪵 Made to order</p>
        </div>

        <div className="p-6 sm:p-8">
          {done ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-4xl">🎉</p>
              <p id="offer-popup-title" className="text-xl font-semibold">You&apos;re in!</p>
              <p className="text-sm text-muted">Our {done} showroom will call or WhatsApp you with the latest offers.</p>
              <button type="button" onClick={() => setOpen(false)} className="mt-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">
                Continue shopping
              </button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submit(e.currentTarget);
              }}
              className="space-y-3"
            >
              <div>
                <p id="offer-popup-title" className="text-2xl font-semibold">Unlock exclusive offers</p>
                <p className="mt-1 text-sm text-muted">Get festival deals and new arrivals first.</p>
              </div>
              <label className="block">
                <span className="text-sm font-medium">Your name</span>
                <input ref={nameRef} name="name" autoComplete="name" className={`mt-1 ${input("name")}`} />
                {fields.name && <span className="text-xs text-red-700">{fields.name}</span>}
              </label>
              <label className="block">
                <span className="text-sm font-medium">Mobile number</span>
                <span className={`mt-1 flex items-center rounded-lg border bg-surface ${fields.mobile ? "border-red-500" : "border-border"}`}>
                  <span className="pl-3 text-sm text-muted">+91</span>
                  <input
                    name="mobile"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    onInput={limitMobile}
                    className="w-full rounded-lg bg-transparent px-2 py-2.5 text-sm outline-none"
                  />
                </span>
                {fields.mobile && <span className="text-xs text-red-700">{fields.mobile}</span>}
              </label>
              <fieldset>
                <legend className="text-sm font-medium">Nearest showroom</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {showrooms.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                      <input type="radio" name="branchId" value={s.id} defaultChecked={showrooms.length === 1} className="accent-[var(--color-brand)]" />
                      {s.name}
                    </label>
                  ))}
                </div>
                {fields.branchId && <span className="text-xs text-red-700">{fields.branchId}</span>}
              </fieldset>
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
              {error && !Object.keys(fields).length && <p className="text-sm text-red-700">{error}</p>}
              <button disabled={pending} className="w-full rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60">
                {pending ? "Saving…" : "Get my offers"}
              </button>
              <p className="text-xs text-muted">
                By continuing you agree that our showroom may call or WhatsApp you about offers. We never share your number.
              </p>
              <button type="button" onClick={close} className="w-full text-center text-sm text-muted underline hover:text-foreground">
                No thanks
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

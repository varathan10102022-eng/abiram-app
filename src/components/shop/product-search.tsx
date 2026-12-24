"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

const noSubscribe = () => () => {};

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Spoken SKUs come out as "sof 0004" or "S O F zero zero four": make them searchable. */
function tidySpoken(text: string) {
  const digits: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
  const words = text.trim().replace(/[.?!]$/, "").split(/\s+/).map((w) => digits[w.toLowerCase()] ?? w);
  // Single letters and digits spoken one by one ("S O F 0 0 4") belong together.
  const joined = words.reduce((out, w, i) => {
    const prev = words[i - 1];
    const glue = i > 0 && w.length === 1 && prev && prev.length === 1;
    return glue ? out + w : out ? `${out} ${w}` : w;
  }, "");
  // "sof 0004" / "SOF0004" → "SOF-0004", the way SKUs are written.
  return joined.replace(/^([a-z]{2,4})[\s-]*(\d+)$/i, (_, l: string, d: string) => `${l.toUpperCase()}-${d}`);
}

/**
 * Search box for products by name or SKU, with a mic button for voice search where the
 * browser supports it (Chrome on Android and desktop). Results open on /shop?q=…
 */
export function ProductSearch({ defaultValue = "", hidden = {}, placeholder = "Search by name or SKU…" }: {
  defaultValue?: string;
  hidden?: Record<string, string>;
  placeholder?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [listening, setListening] = useState(false);
  // Mic only where the browser can listen; the server render shows none.
  const voice = useSyncExternalStore(noSubscribe, () => recognitionCtor() !== null, () => false);
  const [note, setNote] = useState("");
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.stop(), []);

  const go = (q: string) => {
    const p = new URLSearchParams(hidden);
    if (q.trim()) p.set("q", q.trim());
    const s = p.toString();
    router.push(`/shop${s ? `?${s}` : ""}`);
  };

  const listen = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const heard = tidySpoken(e.results[0]?.[0]?.transcript ?? "");
      if (!heard) return;
      setValue(heard);
      go(heard);
    };
    r.onerror = (e) => {
      setNote(e.error === "not-allowed" ? "Allow the microphone to search by voice." : e.error === "no-speech" ? "Didn't hear anything. Try again." : "");
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setNote("");
    setListening(true);
    r.start();
  };

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="flex gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <input
            name="q"
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={listening ? "Listening… say a product or SKU" : placeholder}
            aria-label="Search products by name or SKU"
            className="w-full rounded-lg border border-border bg-surface py-2.5 pl-4 pr-12 text-sm"
          />
          {voice && (
            <button
              type="button"
              onClick={listen}
              aria-label={listening ? "Stop voice search" : "Search by voice"}
              title={listening ? "Stop" : "Search by voice"}
              className={`absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full ${
                listening ? "animate-pulse bg-red-600 text-white" : "text-brand hover:bg-brand-soft"
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
              </svg>
            </button>
          )}
        </div>
        <button className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">Search</button>
      </form>
      {note && <p className="mt-1.5 text-xs text-red-700">{note}</p>}
    </div>
  );
}

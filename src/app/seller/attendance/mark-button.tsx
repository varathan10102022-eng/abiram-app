"use client";

import { useState, useTransition } from "react";
import { markAttendance, type MarkResult } from "./actions";

/** Reads the phone's location (asks permission the first time) and marks present / leaving. */
export function MarkButton({ kind, label, primary = true }: { kind: "in" | "out"; label: string; primary?: boolean }) {
  const [locating, setLocating] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<MarkResult | null>(null);

  function mark() {
    setResult(null);
    if (!("geolocation" in navigator)) {
      setResult({ ok: false, error: "This browser can't read your location. Open the site in Chrome." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        start(async () => {
          setResult(await markAttendance({ kind, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }));
        });
      },
      (err) => {
        setLocating(false);
        setResult({
          ok: false,
          error:
            err.code === err.PERMISSION_DENIED
              ? "Location permission is off. Allow location for this site (tap the 🔒 in the address bar → Permissions → Location), then try again."
              : err.code === err.TIMEOUT
                ? "Finding your location took too long. Turn on GPS and try again."
                : "Couldn't find your location. Turn on GPS / Location and try again.",
        });
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  const busy = locating || pending;
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={mark}
        disabled={busy}
        className={`w-full rounded-xl px-5 py-4 text-base font-semibold disabled:opacity-60 ${
          primary ? "bg-brand text-white hover:bg-brand-strong" : "border border-brand text-brand hover:bg-brand-soft"
        }`}
      >
        {locating ? "📍 Finding your location…" : pending ? "Checking…" : label}
      </button>
      {result && (
        <p
          role="status"
          className={`rounded-lg px-4 py-3 text-sm ring-1 ${result.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200"}`}
        >
          {result.ok ? `✓ ${result.message}` : result.error}
        </p>
      )}
    </div>
  );
}

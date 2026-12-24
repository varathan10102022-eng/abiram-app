"use client";

import { useState, useTransition } from "react";
import type { ProformaView } from "@/lib/proforma";
import { needsAsking, shortBy } from "@/lib/make-check";
import { askProduction } from "@/app/seller/quotations/make-check-actions";


/**
 * Quotation page, seller: pieces this showroom doesn't have. Made-to-order ones go to production
 * as "can you make it?"; the answer shows here and the invoice opens up after a Yes.
 */
export function MakeCheckPanel({ pi, branchName }: { pi: ProformaView; branchName: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // A custom order was already approved by production; its progress shows under "Sent to production".
  if (pi.status === "CANCELLED" || pi.invoice || pi.customOrder) return null;

  const lines = pi.items
    .map((i) => ({ ...i, line: { name: i.name, qty: i.qty, stockHere: i.stockNow, makeable: i.makeable, makeCheck: i.makeCheck } }))
    .filter((i) => shortBy(i.line) > 0);
  if (lines.length === 0) return null;
  const canAsk = lines.some((i) => needsAsking(i.line));

  function ask() {
    setMessage(null);
    start(async () => {
      const r = await askProduction(pi.id);
      setMessage(r.ok ? { ok: true, text: `✓ Asked production about ${r.asked} item${r.asked > 1 ? "s" : ""}. You'll get a notification when they answer.` } : { ok: false, text: r.error });
    });
  }

  return (
    <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 print:hidden" aria-label="Pieces not in this showroom">
      <h2 className="font-semibold">🏭 Not in stock at {branchName}</h2>
      <p className="mt-0.5 text-sm text-muted">{pi.stockNote
          ? "Give the customer the quotation. When they confirm, ask production how long it takes. Payment and invoice open after production says yes."
          : "The customer can have the quotation now. The invoice waits until every piece below is sorted."}</p>
      <ul className="mt-3 space-y-2">
        {lines.map((i) => {
          const short = shortBy(i.line);
          const name = [i.name, i.label].filter(Boolean).join(" – ");
          return (
            <li key={i.id} className="rounded-xl bg-surface p-3 text-sm ring-1 ring-border">
              <p className="font-medium">
                {name} <span className="font-normal text-muted">· need {short} more{i.stockNow > 0 ? ` (${i.stockNow} here)` : ""}</span>
              </p>
              <p className="mt-1">
                {!i.makeable ? (
                  <span className="text-amber-900">Not made by us — ask the other showroom to send it (delivery challan).</span>
                ) : i.makeCheck === "YES" ? (
                  <span className="text-emerald-800">
                    ✓ Production can make it in about {i.makeDays} days{i.makeNote ? ` · “${i.makeNote}”` : ""}
                    {i.makeAnsweredBy ? ` — ${i.makeAnsweredBy}` : ""}
                  </span>
                ) : i.makeCheck === "NO" ? (
                  <span className="text-red-800">
                    ✗ Production can&apos;t make it: “{i.makeNote}”{i.makeAnsweredBy ? ` — ${i.makeAnsweredBy}` : ""}
                  </span>
                ) : i.makeCheck === "ASKED" ? (
                  <span className="text-amber-900">⏳ Asked production — waiting for their answer.</span>
                ) : (
                  <span className="text-muted">{i.madeByUs ? `Made by us${i.productionDays ? ` (usually ${i.productionDays} days)` : ""}` : "Not in any showroom"} — production not asked yet.</span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {canAsk && (
        <button
          type="button"
          onClick={ask}
          disabled={pending}
          className="mt-3 w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60 sm:w-auto"
        >
          {pending ? "Asking…" : lines.some((i) => i.makeCheck === "NO") ? "Ask production again" : pi.stockNote ? "Customer confirmed → ask production the time" : "Ask production: can you make it?"}
        </button>
      )}
      {message && (
        <p role="status" className={`mt-2 text-sm ${message.ok ? "text-emerald-800" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

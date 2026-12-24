import Link from "next/link";
import type { Showroom } from "@/lib/shop";
import { Reveal } from "./reveal";
import { directionsHref, telHref, whatsappHref } from "@/lib/showrooms";

/** One card per showroom: address, hours, call / WhatsApp / directions. */
export function ShowroomCards({ showrooms, compact = false }: { showrooms: Showroom[]; compact?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {showrooms.map((s, i) => {
        const wa = s.phone ? whatsappHref(s.phone, `Hello ${s.name} showroom, I'd like to know more about your furniture.`) : null;
        const address = s.address && s.address !== s.city ? `${s.address}, ${s.city}` : s.city;
        return (
          <Reveal key={s.id} index={i}>
          <article id={`showroom-${s.id}`} className="flex scroll-mt-28 flex-col gap-3 h-full rounded-2xl border border-border bg-surface p-5 card-shadow">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Showroom</p>
              <h3 className="text-lg font-semibold">{s.name}</h3>
              <p className="mt-1 text-sm text-muted">📍 {address}</p>
              {s.hours && <p className="mt-1 text-sm text-muted">🕘 {s.hours}</p>}
              {s.phone && !compact && <p className="mt-1 text-sm text-muted">📞 {s.phone}</p>}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <a
                href={directionsHref(s)}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-strong"
              >
                Get directions
              </a>
              {s.phone && (
                <a href={telHref(s.phone)} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
                  Call
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
                  WhatsApp
                </a>
              )}
              <Link href={`/showrooms?branch=${s.id}#book`} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
                Book a visit
              </Link>
            </div>
          </article>
          </Reveal>
        );
      })}
    </div>
  );
}

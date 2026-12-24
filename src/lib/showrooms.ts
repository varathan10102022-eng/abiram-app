// Contact links for a showroom card. Pure helpers, safe on server and client.

type Contact = { name: string; address: string; city: string; phone: string | null; mapUrl: string | null };

const digits = (phone: string) => phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");

export function telHref(phone: string) {
  const d = digits(phone);
  return d.length === 10 ? `tel:+91${d}` : `tel:${d}`;
}

/** WhatsApp only works for 10-digit mobile numbers. */
export function whatsappHref(phone: string, text: string) {
  const d = digits(phone);
  return /^[6-9]\d{9}$/.test(d) ? `https://wa.me/91${d}?text=${encodeURIComponent(text)}` : null;
}

/** The saved Google Maps link, or a Maps search for the address. */
export function directionsHref(s: Contact) {
  if (s.mapUrl && /^https:\/\//.test(s.mapUrl)) return s.mapUrl;
  const query = [s.name === s.city ? "" : s.name, s.address, s.city, "Tamil Nadu"].filter(Boolean);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([...new Set(query)].join(", "))}`;
}

export const VISIT_SLOTS = ["Morning (10 am – 1 pm)", "Afternoon (1 pm – 5 pm)", "Evening (5 pm – 8 pm)"] as const;

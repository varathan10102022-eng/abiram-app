"use client";

import { useEffect, useState } from "react";
import type { ProformaView } from "@/lib/proforma";

/** Indian mobile → the 12-digit form WhatsApp and the dialler want (91 + 10 digits). */
function intlMobile(mobile: string) {
  const d = mobile.replace(/\D/g, "");
  const ten = d.length > 10 ? d.slice(-10) : d;
  return ten.length === 10 ? `91${ten}` : null;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** The message the seller sends; each product's link shows its photo in WhatsApp. */
function enquiryText(pi: ProformaView, origin: string) {
  const name = pi.customer.name.trim() || "there";
  const lines = pi.items.map((i) => {
    const item = [i.name, i.label].filter(Boolean).join(" – ");
    return `• ${item}${i.qty > 1 ? ` × ${i.qty}` : ""} — ${rupees(i.price)}${i.qty > 1 ? " each" : ""}${pi.customOrder ? "" : `\n${origin}/products/${i.productId}`}`; // a custom order has no page on the website
  });
  const what = pi.items.length > 1 ? "these products" : "this product";
  return [
    `Hi ${name},`,
    "",
    `You have enquired for ${what} at Abirami Home Furniture, ${pi.branch.name}:`,
    "",
    ...lines,
    "",
    ...(pi.stockNote ? [pi.stockNote, ""] : []),
    "Please let us know if you have any queries.",
    "",
    `— ${pi.seller.name}${pi.branch.phone ? `, ${pi.branch.phone}` : ""}`,
  ].join("\n");
}

/**
 * Quotation page: call the customer, or open WhatsApp with the enquiry message ready (the product
 * links show their photos).
 */
export function CustomerContact({ pi }: { pi: ProformaView }) {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setOrigin(window.location.origin);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const mobile = intlMobile(pi.customer.mobile);
  if (!mobile) return null;
  const text = origin ? enquiryText(pi, origin) : "";
  const waHref = `https://wa.me/${mobile}?text=${encodeURIComponent(text)}`;

  const btn = "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold";
  return (
    <section className="mb-4 rounded-2xl border border-border bg-surface p-4 print:hidden" aria-label="Contact the customer">
      <p className="text-sm">
        <b>{pi.customer.name}</b> · <span className="text-muted">{pi.customer.mobile}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`tel:+${mobile}`} className={`${btn} border border-brand text-brand hover:bg-brand-soft`}>
          📞 Call
        </a>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!text}
          className={`${btn} bg-[#25D366] text-white hover:brightness-95 ${text ? "" : "pointer-events-none opacity-60"}`}
        >
          <WhatsAppIcon /> WhatsApp
        </a>
      </div>
    </section>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z" />
    </svg>
  );
}

// Safe to import from browser code (no server-only).
/** The GST rate a seller can switch on when making an invoice (off by default). */
export const GST_RATE = 18;

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * GST added on top of the rates: CGST + SGST, half each. `percent` 0 = no GST.
 * The invoice total (what the customer pays) is `total`.
 */
export function gstTotals(subtotal: number, percent: number) {
  const sub = r2(subtotal);
  const gst = percent > 0 ? r2((sub * percent) / 100) : 0;
  const cgst = r2(gst / 2);
  return { subtotal: sub, gst, cgst, sgst: r2(gst - cgst), total: r2(sub + gst), half: percent / 2 };
}

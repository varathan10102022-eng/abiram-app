// Safe to import from browser code (no server-only).

/**
 * What a mobile number box may hold: digits only, never more than 10. A pasted or auto-filled
 * +91 / 0 in front is dropped, so "+91 98765 43210" becomes 9876543210.
 */
export function tenDigits(text: string) {
  const digits = text.replace(/\D/g, "").replace(/^0+/, "");
  return (digits.length >= 12 && digits.startsWith("91") ? digits.slice(2) : digits).slice(0, 10);
}

/** onInput for boxes React doesn't control (defaultValue + form data). */
export function limitMobile(e: { currentTarget: HTMLInputElement }) {
  const box = e.currentTarget;
  const next = tenDigits(box.value);
  if (next !== box.value) box.value = next;
}

"use client";

import { DEFAULT_PRODUCTION_DAYS, MAX_PRODUCTION_DAYS } from "@/lib/made-to-order";

export type MadeByUsValue = { madeByUs: boolean | null; days: string };

/** For the action: the answer as sent to the server (unanswered = undefined, so it's asked for). */
export const madeByUsPayload = (v: MadeByUsValue) => ({
  madeByUs: v.madeByUs ?? undefined,
  productionDays: v.madeByUs ? (v.days.trim() === "" ? null : Number(v.days)) : null,
});

/**
 * "Is this a production product?" — Yes (we make it: customers can order it even when none is in
 * stock, and see how many days making takes) or No (bought in: can only be ordered while in stock).
 */
export function MadeByUsField({
  value,
  onChange,
  errors,
}: {
  value: MadeByUsValue;
  onChange: (v: MadeByUsValue) => void;
  errors: { madeByUs?: string; productionDays?: string };
}) {
  const choice = (yes: boolean) =>
    `flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
      value.madeByUs === yes ? "border-brand bg-brand-soft" : "border-border bg-surface hover:bg-brand-soft"
    }`;
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Is this a production product (made in our workshop)?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={choice(true)}>
          <input
            type="radio"
            name="madeByUs"
            checked={value.madeByUs === true}
            onChange={() => onChange({ madeByUs: true, days: value.days || String(DEFAULT_PRODUCTION_DAYS) })}
            className="mt-0.5 accent-brand"
          />
          <span>
            <span className="block font-medium">Yes, we make it</span>
            <span className="text-xs text-muted">Customers can order it even when none is in stock.</span>
          </span>
        </label>
        <label className={choice(false)}>
          <input
            type="radio"
            name="madeByUs"
            checked={value.madeByUs === false}
            onChange={() => onChange({ ...value, madeByUs: false })}
            className="mt-0.5 accent-brand"
          />
          <span>
            <span className="block font-medium">No, bought in</span>
            <span className="text-xs text-muted">E.g. imported. Can be ordered only while in stock.</span>
          </span>
        </label>
      </div>
      {errors.madeByUs && <p className="text-sm text-red-700">{errors.madeByUs}</p>}
      {value.madeByUs && (
        <label className="block max-w-xs">
          <span className="text-sm font-medium">Days to make one</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PRODUCTION_DAYS}
            value={value.days}
            onChange={(e) => onChange({ ...value, days: e.target.value })}
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
          <span className="mt-1 block text-xs text-muted">Customers see “made to order in about {value.days || "…"} days” when it&apos;s out of stock.</span>
          {errors.productionDays && <span className="block text-sm text-red-700">{errors.productionDays}</span>}
        </label>
      )}
    </fieldset>
  );
}

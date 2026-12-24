"use client";

import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { fieldErrors } from "@/lib/product-input";
import { MAX_MEASUREMENT_PHOTOS, MAX_REFERENCE_PHOTOS, cleanMobile, customOrderInput } from "@/lib/custom-order-input";
import { isValidMobile } from "@/lib/roles";
import { uploadPhoto } from "@/lib/upload-client";
import { findCustomer } from "../quotations/actions";
import { saveCustomOrder } from "./actions";
import { tenDigits } from "@/lib/mobile-input";

export type CustomCategory = { id: string; name: string; sizes: string[] };
type Photo = { key: string; url: string; uploadId: string | null; error?: string }; // uploadId null = still uploading
export type CustomOrderInitial = {
  categoryId: string;
  size: string;
  quantity: string;
  price: string;
  notes: string;
  customerName: string;
  customerMobile: string;
  customerAddress: string;
  references: { uploadId: string; url: string }[];
  measurements: { uploadId: string; url: string }[];
};
export const EMPTY_CUSTOM_ORDER: CustomOrderInitial = {
  categoryId: "", size: "", quantity: "1", price: "", notes: "", customerName: "", customerMobile: "", customerAddress: "", references: [], measurements: [],
};

const inputCls = "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/,/g, "")));
const toPhotos = (ps: { uploadId: string; url: string }[]): Photo[] => ps.map((p) => ({ key: p.uploadId, url: p.url, uploadId: p.uploadId }));

export function CustomOrderForm({ orderId, categories, initial }: { orderId: string | null; categories: CustomCategory[]; initial: CustomOrderInitial }) {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [v, setV] = useState({
    categoryId: initial.categoryId, size: initial.size, quantity: initial.quantity, price: initial.price, notes: initial.notes,
    customerName: initial.customerName, customerMobile: initial.customerMobile, customerAddress: initial.customerAddress,
  });
  const [references, setReferences] = useState(() => toPhotos(initial.references));
  const [measurements, setMeasurements] = useState(() => toPhotos(initial.measurements));
  const [signed, setSigned] = useState(false);
  const [restricted, setRestricted] = useState(false);

  const sizes = categories.find((c) => c.id === v.categoryId)?.sizes ?? [];
  // Typing another size: chosen by the seller, or the only way when the category has no list.
  const [other, setOther] = useState(initial.size !== "" && !sizes.includes(initial.size));
  const typing = other || sizes.length === 0;
  const uploading = [...references, ...measurements].some((p) => p.uploadId === null && !p.error);
  const set = (change: Partial<typeof v>) => setV((x) => ({ ...x, ...change }));

  async function lookUp(mobile: string) {
    if (!isValidMobile(cleanMobile(mobile))) return setRestricted(false);
    const c = await findCustomer(mobile).catch(() => null);
    setRestricted(c?.restricted ?? false);
    // Returning customer: fill in what the seller hasn't typed.
    if (c) setV((x) => ({ ...x, customerName: x.customerName || c.name, customerAddress: x.customerAddress || c.address }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const ids = (ps: Photo[]) => ps.flatMap((p) => (p.uploadId ? [p.uploadId] : []));
    const payload = { ...v, quantity: num(v.quantity), price: num(v.price), references: ids(references), measurements: ids(measurements), signed };
    const show = (found: Record<string, string>) => {
      setErrors(found);
      // After the messages are drawn, bring the first one into view.
      setTimeout(() => document.querySelector("[data-error]")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    };
    const check = customOrderInput.safeParse(payload);
    if (!check.success) return show(fieldErrors(check.error));
    setErrors({});
    start(async () => {
      const res = await saveCustomOrder(orderId, payload); // opens the order's page when it's saved
      if (res?.errors) show(res.errors);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Card title="1. Product">
        <Field label="Product category" error={errors.categoryId}>
          <select
            className={inputCls}
            value={v.categoryId}
            onChange={(e) => {
              set({ categoryId: e.target.value, size: "" });
              setOther(false);
            }}
          >
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>

        {v.categoryId && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Product size</legend>
            {sizes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {[...sizes, null].map((s) => {
                  const active = s === null ? other : !other && v.size === s;
                  return (
                    <button
                      key={s ?? "other"}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setOther(s === null);
                        set({ size: s ?? "" });
                      }}
                      className={`rounded-lg border px-3 py-2 text-sm ${active ? "border-brand bg-brand-soft font-medium text-brand" : "border-border bg-surface hover:bg-brand-soft"}`}
                    >
                      {s ?? "Other size"}
                    </button>
                  );
                })}
              </div>
            )}
            {typing && (
              <input className={`${inputCls} ${sizes.length ? "mt-2" : ""}`} aria-label="Type the size" value={v.size} onChange={(e) => set({ size: e.target.value })} placeholder="e.g. 7 x 6½ ft" maxLength={60} />
            )}
            <Err text={errors.size} />
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Quantity" error={errors.quantity}>
            <input className={inputCls} inputMode="numeric" value={v.quantity} onChange={(e) => set({ quantity: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          </Field>
          <Field label="Price per piece (₹)" error={errors.price} hint="Agreed with the customer.">
            <input className={inputCls} inputMode="decimal" value={v.price} onChange={(e) => set({ price: e.target.value })} placeholder="45000" />
          </Field>
        </div>
        <Field label="Wood, colour, fabric and other details (optional)" error={errors.notes}>
          <textarea className={`${inputCls} min-h-20`} value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={500} />
        </Field>
      </Card>

      <Card title="2. Photos">
        <PhotoField label="Reference photo from the customer" hint="What they want it to look like." max={MAX_REFERENCE_PHOTOS} photos={references} onChange={setReferences} error={errors.references} />
        <PhotoField label="Measurement sheet signed by the customer" hint="Write the measurements on paper, get the customer's signature and take a clear photo." max={MAX_MEASUREMENT_PHOTOS} photos={measurements} onChange={setMeasurements} error={errors.measurements} />
        <div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
            <span>The customer has checked and signed these measurements.</span>
          </label>
          <Err text={errors.signed} />
        </div>
      </Card>

      <Card title="3. Customer">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mobile number" error={errors.customerMobile}>
            <input
              className={inputCls}
              type="tel"
              inputMode="numeric"
              value={v.customerMobile}
              onChange={(e) => set({ customerMobile: tenDigits(e.target.value) })}
              onBlur={(e) => lookUp(e.target.value)}
              placeholder="10-digit mobile number"
            />
          </Field>
          <Field label="Name" error={errors.customerName}>
            <input className={inputCls} value={v.customerName} onChange={(e) => set({ customerName: e.target.value })} maxLength={80} />
          </Field>
        </div>
        {restricted && <p className="text-sm text-red-700">This customer is restricted. Ask the master admin before selling.</p>}
        <Field label="Address (optional)" error={errors.customerAddress}>
          <textarea className={inputCls} rows={2} value={v.customerAddress} onChange={(e) => set({ customerAddress: e.target.value })} maxLength={300} />
        </Field>
      </Card>

      {Object.keys(errors).length > 0 && (
        <p role="alert" data-error={errors._form ? "" : undefined} className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          {errors._form ?? "Please fix the highlighted fields."}
        </p>
      )}
      <button disabled={pending || uploading || restricted} className="w-full rounded-lg bg-brand px-5 py-3 font-medium text-white hover:bg-brand-strong disabled:opacity-60 sm:w-auto">
        {uploading ? "Uploading photos…" : pending ? "Sending…" : orderId ? "Send again to production" : "Send to production for approval"}
      </button>
    </form>
  );
}

function PhotoField({ label, hint, max, photos, onChange, error }: { label: string; hint: string; max: number; photos: Photo[]; onChange: (fn: (ps: Photo[]) => Photo[]) => void; error?: string }) {
  const id = useId();
  async function add(files: File[]) {
    const room = Math.max(0, max - photos.length);
    await Promise.all(
      files.slice(0, room).map(async (file) => {
        const key = Math.random().toString(36).slice(2);
        const preview = URL.createObjectURL(file);
        onChange((ps) => [...ps, { key, url: preview, uploadId: null }]);
        let done: Partial<Photo>;
        try {
          const up = await uploadPhoto(file, "custom-order");
          done = { uploadId: up.id, url: up.url };
        } catch (e) {
          done = { error: e instanceof Error ? e.message : "Upload failed. Please try again." };
        }
        onChange((ps) => ps.map((p) => (p.key === key ? { ...p, ...done } : p)));
        if (done.url) URL.revokeObjectURL(preview);
      }),
    );
  }
  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <p className="mb-2 text-xs text-muted">{hint}</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {photos.map((p) => (
          <div key={p.key} className={`relative aspect-square overflow-hidden rounded-xl bg-stone-100 ring-1 ${p.error ? "ring-red-300" : "ring-border"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local previews and /media photos */}
            <img src={p.url} alt="" className={`h-full w-full object-cover ${p.uploadId ? "" : "opacity-40"}`} />
            {!p.uploadId && <span className={`absolute inset-x-1 top-1/2 -translate-y-1/2 text-center text-xs font-medium ${p.error ? "text-red-800" : ""}`}>{p.error ?? "Uploading…"}</span>}
            {(p.uploadId || p.error) && (
              <button type="button" onClick={() => onChange((ps) => ps.filter((x) => x.key !== p.key))} className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white hover:bg-black/80">
                Remove
              </button>
            )}
          </div>
        ))}
        {photos.length < max && (
          <label htmlFor={id} className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border p-2 text-center text-xs text-muted hover:border-brand hover:bg-brand-soft">
            <span className="text-2xl leading-none">+</span>
            Add photo
          </label>
        )}
      </div>
      <input
        id={id}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <Err text={error} />
    </div>
  );
}

function Err({ text }: { text?: string }) {
  return text ? <p data-error="" className="mt-1.5 text-sm text-red-700">{text}</p> : null;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-5 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error ? <Err text={error} /> : hint ? <span className="mt-1.5 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

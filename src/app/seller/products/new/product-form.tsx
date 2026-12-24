"use client";

import { useActionState, useId, useRef, useState, type FormEvent } from "react";
import {
  EXTRA_ANGLES,
  MAX_COLOURS,
  MAX_EXTRA_PHOTOS_PER_COLOUR,
  REQUIRED_ANGLES,
  fieldErrors,
  productInput,
} from "@/lib/product-input";
import { uploadPhoto } from "@/lib/upload-client";
import { MadeByUsField, madeByUsPayload, type MadeByUsValue } from "@/components/made-by-us-field";
import { submitProduct, type SubmitProductState } from "../actions";

type Category = { id: string; name: string };
type RequiredAngle = (typeof REQUIRED_ANGLES)[number]["angle"];
type ExtraAngle = (typeof EXTRA_ANGLES)[number]["angle"];

type Photo =
  | { status: "uploading"; preview: string }
  | { status: "done"; uploadId: string; url: string }
  | { status: "error"; message: string };

type Extra = { key: string; angle: ExtraAngle; photo: Photo };

type Colour = {
  key: string;
  colorName: string;
  colorHex: string;
  quantity: string;
  required: Partial<Record<RequiredAngle, Photo>>;
  extras: Extra[];
};

const newKey = () => Math.random().toString(36).slice(2, 10);
const emptyColour = (): Colour => ({ key: newKey(), colorName: "", colorHex: "#8a5a2b", quantity: "", required: {}, extras: [] });

const input =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function ProductForm({ categories, branchName, submitLabel = "Submit for catalog review" }: { categories: Category[]; branchName: string; submitLabel?: string }) {
  const [state, formAction, pending] = useActionState<SubmitProductState, FormData>(submitProduct, {});
  const [clientErrors, setClientErrors] = useState<Record<string, string> | null>(null);
  const [details, setDetails] = useState({
    name: "",
    categoryId: "",
    type: "",
    size: "",
    material: "",
    description: "",
    mrp: "",
    sellingPrice: "",
  });
  const [made, setMade] = useState<MadeByUsValue>({ madeByUs: null, days: "" });
  const [colours, setColours] = useState<Colour[]>([emptyColour()]);

  const errors = clientErrors ?? state.errors ?? {};
  const uploading = colours.some(
    (c) => Object.values(c.required).some((p) => p?.status === "uploading") || c.extras.some((e) => e.photo.status === "uploading"),
  );

  const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/,/g, "")));
  const payload = {
    name: details.name,
    categoryId: details.categoryId,
    type: details.type,
    size: details.size,
    material: details.material,
    description: details.description,
    ...madeByUsPayload(made),
    mrp: num(details.mrp),
    sellingPrice: num(details.sellingPrice),
    variants: colours.map((c) => ({
      colorName: c.colorName,
      colorHex: c.colorHex,
      quantity: num(c.quantity),
      images: [
        ...REQUIRED_ANGLES.flatMap(({ angle }) => {
          const p = c.required[angle];
          return p?.status === "done" ? [{ uploadId: p.uploadId, angle }] : [];
        }),
        ...c.extras.flatMap((e) => (e.photo.status === "done" ? [{ uploadId: e.photo.uploadId, angle: e.angle }] : [])),
      ],
    })),
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (uploading) {
      e.preventDefault();
      setClientErrors({ _form: "Please wait for the photos to finish uploading." });
      return;
    }
    const check = productInput.safeParse(payload);
    if (!check.success) {
      e.preventDefault();
      setClientErrors(fieldErrors(check.error));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setClientErrors(null);
  }

  const updateColour = (key: string, fn: (c: Colour) => Colour) =>
    setColours((cs) => cs.map((c) => (c.key === key ? fn(c) : c)));

  async function handleRequired(colourKey: string, angle: RequiredAngle, file: File) {
    const preview = URL.createObjectURL(file);
    updateColour(colourKey, (c) => ({ ...c, required: { ...c.required, [angle]: { status: "uploading", preview } } }));
    let photo: Photo;
    try {
      const up = await uploadPhoto(file);
      photo = { status: "done", uploadId: up.id, url: up.url };
    } catch (err) {
      photo = { status: "error", message: (err as Error).message };
    }
    URL.revokeObjectURL(preview);
    updateColour(colourKey, (c) => ({ ...c, required: { ...c.required, [angle]: photo } }));
  }

  async function handleExtras(colourKey: string, files: File[]) {
    const colour = colours.find((c) => c.key === colourKey);
    const room = MAX_EXTRA_PHOTOS_PER_COLOUR - (colour?.extras.length ?? 0);
    const added = files.slice(0, Math.max(0, room)).map((file) => ({
      file,
      extra: { key: newKey(), angle: "DETAIL" as ExtraAngle, photo: { status: "uploading", preview: URL.createObjectURL(file) } as Photo },
    }));
    updateColour(colourKey, (c) => ({ ...c, extras: [...c.extras, ...added.map((a) => a.extra)] }));
    await Promise.all(
      added.map(async ({ file, extra }) => {
        let photo: Photo;
        try {
          const up = await uploadPhoto(file);
          photo = { status: "done", uploadId: up.id, url: up.url };
        } catch (err) {
          photo = { status: "error", message: (err as Error).message };
        }
        if (extra.photo.status === "uploading") URL.revokeObjectURL(extra.photo.preview);
        updateColour(colourKey, (c) => ({
          ...c,
          extras: c.extras.map((x) => (x.key === extra.key ? { ...x, photo } : x)),
        }));
      }),
    );
  }

  return (
    <form action={formAction} onSubmit={onSubmit} className="max-w-4xl space-y-8" noValidate>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      {errors._form && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          {errors._form}
        </p>
      )}
      {Object.keys(errors).length > 0 && !errors._form && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          Please fix the highlighted fields below.
        </p>
      )}

      {/* ── Details */}
      <Card title="Product details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Suggested name" error={errors.name} hint="The catalog admin may refine the final name." className="sm:col-span-2">
            <input
              className={input}
              value={details.name}
              onChange={(e) => setDetails({ ...details, name: e.target.value })}
              placeholder="e.g. Aria 3-Seater Fabric Sofa"
              maxLength={120}
            />
          </Field>
          <Field label="Category" error={errors.categoryId}>
            <select
              className={input}
              value={details.categoryId}
              onChange={(e) => setDetails({ ...details, categoryId: e.target.value })}
            >
              <option value="">Choose…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Type" error={errors.type} optional>
            <input className={input} value={details.type} onChange={(e) => setDetails({ ...details, type: e.target.value })} placeholder="e.g. 3-seater, King, 4-door" maxLength={60} />
          </Field>
          <Field label="Size" error={errors.size} optional>
            <input className={input} value={details.size} onChange={(e) => setDetails({ ...details, size: e.target.value })} placeholder="W x D x H, e.g. 210 x 90 x 85 cm" maxLength={60} />
          </Field>
          <Field label="Material" error={errors.material} optional>
            <input className={input} value={details.material} onChange={(e) => setDetails({ ...details, material: e.target.value })} placeholder="e.g. Teak frame, fabric" maxLength={80} />
          </Field>
          <Field label="Description" error={errors.description} optional className="sm:col-span-2">
            <textarea className={`${input} min-h-20`} value={details.description} onChange={(e) => setDetails({ ...details, description: e.target.value })} maxLength={1000} />
          </Field>
          <div className="sm:col-span-2">
            <MadeByUsField value={made} onChange={setMade} errors={{ madeByUs: errors.madeByUs, productionDays: errors.productionDays }} />
          </div>
        </div>
      </Card>

      {/* ── Price */}
      <Card title="Price" subtitle="Same price for every colour. The master admin sets the minimum selling price later.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="MRP (₹)" error={errors.mrp}>
            <input className={input} inputMode="decimal" value={details.mrp} onChange={(e) => setDetails({ ...details, mrp: e.target.value })} placeholder="58000" />
          </Field>
          <Field label="Selling price (₹)" error={errors.sellingPrice}>
            <input className={input} inputMode="decimal" value={details.sellingPrice} onChange={(e) => setDetails({ ...details, sellingPrice: e.target.value })} placeholder="49999" />
          </Field>
        </div>
      </Card>

      {/* ── Colours */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Colours, photos & quantity</h2>
          <p className="text-sm text-muted">
            Add each colour this product comes in. Every colour needs 4 photos: front, right side, left side and isometric (from a front corner). Add up to 4 more if you have them, such as a close-up or room view.
            Upload the full-quality photos straight from the camera (up to 30 MB each) — the catalog team edits them.
          </p>
          {errors.variants && <p className="mt-1 text-sm text-red-700">{errors.variants}</p>}
        </div>

        {colours.map((colour, i) => (
          <ColourCard
            key={colour.key}
            index={i}
            colour={colour}
            branchName={branchName}
            errors={errors}
            canRemove={colours.length > 1}
            onChange={(fn) => updateColour(colour.key, fn)}
            onRemove={() => setColours((cs) => cs.filter((c) => c.key !== colour.key))}
            onRequiredFile={(angle, file) => handleRequired(colour.key, angle, file)}
            onExtraFiles={(files) => handleExtras(colour.key, files)}
          />
        ))}

        {colours.length < MAX_COLOURS && (
          <button
            type="button"
            onClick={() => setColours((cs) => [...cs, emptyColour()])}
            className="w-full rounded-xl border-2 border-dashed border-border px-4 py-3 text-sm font-medium text-brand hover:border-brand hover:bg-brand-soft"
          >
            + Add another colour
          </button>
        )}
      </section>

      <div className="sticky bottom-[var(--tabbar-h,0px)] -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-4 backdrop-blur md:-mx-8 md:px-8">
        {uploading && <span className="text-sm text-muted">Uploading photos…</span>}
        <button
          disabled={pending || uploading}
          className="rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-strong disabled:opacity-60"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

function ColourCard({
  index,
  colour,
  branchName,
  errors,
  canRemove,
  onChange,
  onRemove,
  onRequiredFile,
  onExtraFiles,
}: {
  index: number;
  colour: Colour;
  branchName: string;
  errors: Record<string, string>;
  canRemove: boolean;
  onChange: (fn: (c: Colour) => Colour) => void;
  onRemove: () => void;
  onRequiredFile: (angle: RequiredAngle, file: File) => void;
  onExtraFiles: (files: File[]) => void;
}) {
  const e = (field: string) => errors[`variants.${index}.${field}`];
  const extraInput = useRef<HTMLInputElement>(null);
  const doneCount =
    Object.values(colour.required).filter((p) => p?.status === "done").length +
    colour.extras.filter((x) => x.photo.status === "done").length;

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-semibold">
          Colour {index + 1}
          {colour.colorName && <span className="font-normal text-muted"> · {colour.colorName}</span>}
        </h3>
        <div className="flex items-center gap-3">
          <span className={`text-xs ${doneCount >= 4 ? "text-emerald-700" : "text-muted"}`}>{doneCount} photo{doneCount === 1 ? "" : "s"}</span>
          {canRemove && (
            <button type="button" onClick={onRemove} className="text-sm text-red-700 hover:underline">
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto_10rem]">
        <Field label="Colour name" error={e("colorName")}>
          <input
            className={input}
            value={colour.colorName}
            onChange={(ev) => onChange((c) => ({ ...c, colorName: ev.target.value }))}
            placeholder="e.g. Beige, Walnut brown"
            maxLength={40}
          />
        </Field>
        <Field label="Swatch">
          <input
            type="color"
            value={colour.colorHex}
            onChange={(ev) => onChange((c) => ({ ...c, colorHex: ev.target.value }))}
            className="h-[42px] w-16 cursor-pointer rounded-lg border border-border bg-surface p-1"
            aria-label="Colour swatch"
          />
        </Field>
        <Field label="Qty available" error={e("quantity")} hint={`At ${branchName}`}>
          <input
            className={input}
            inputMode="numeric"
            value={colour.quantity}
            onChange={(ev) => onChange((c) => ({ ...c, quantity: ev.target.value.replace(/\D/g, "") }))}
            placeholder="0"
          />
        </Field>
      </div>

      <p className="mb-2 mt-5 text-sm font-medium">Required photos</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {REQUIRED_ANGLES.map((a) => (
          <PhotoSlot
            key={a.angle}
            label={a.label}
            hint={a.hint}
            photo={colour.required[a.angle]}
            onFile={(file) => onRequiredFile(a.angle, file)}
            onRemove={() =>
              onChange((c) => {
                const required = { ...c.required };
                delete required[a.angle];
                return { ...c, required };
              })
            }
          />
        ))}
      </div>
      {e("images") && <p className="mt-2 text-sm text-red-700">{e("images")}</p>}

      <div className="mt-5 flex items-center justify-between">
        <p className="text-sm font-medium">
          Extra photos <span className="font-normal text-muted">(optional, up to {MAX_EXTRA_PHOTOS_PER_COLOUR})</span>
        </p>
        {colour.extras.length < MAX_EXTRA_PHOTOS_PER_COLOUR && (
          <>
            <button type="button" onClick={() => extraInput.current?.click()} className="text-sm font-medium text-brand hover:underline">
              + Add photos
            </button>
            <input
              ref={extraInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(ev) => {
                onExtraFiles(Array.from(ev.target.files ?? []));
                ev.target.value = "";
              }}
            />
          </>
        )}
      </div>
      {colour.extras.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {colour.extras.map((x) => (
            <div key={x.key} className="space-y-1.5">
              <PhotoPreview
                photo={x.photo}
                onRemove={() => onChange((c) => ({ ...c, extras: c.extras.filter((y) => y.key !== x.key) }))}
              />
              <select
                value={x.angle}
                onChange={(ev) =>
                  onChange((c) => ({
                    ...c,
                    extras: c.extras.map((y) => (y.key === x.key ? { ...y, angle: ev.target.value as ExtraAngle } : y)),
                  }))
                }
                className="w-full rounded-md border border-border bg-surface px-2 py-1 text-xs"
                aria-label="Photo type"
              >
                {EXTRA_ANGLES.map((a) => (
                  <option key={a.angle} value={a.angle}>{a.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhotoSlot({
  label,
  hint,
  photo,
  onFile,
  onRemove,
}: {
  label: string;
  hint: string;
  photo: Photo | undefined;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      {photo && photo.status !== "error" ? (
        <PhotoPreview photo={photo} onRemove={onRemove} />
      ) : (
        <label
          htmlFor={id}
          className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-2 text-center hover:border-brand hover:bg-brand-soft ${
            photo?.status === "error" ? "border-red-300 bg-red-50" : "border-border"
          }`}
        >
          <span className="text-2xl leading-none text-muted">+</span>
          <span className="text-xs text-muted">{photo?.status === "error" ? photo.message : hint}</span>
        </label>
      )}
      <input
        id={id}
        type="file"
        accept="image/*"
        hidden
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          if (file) onFile(file);
          ev.target.value = "";
        }}
      />
      <p className="text-center text-xs font-medium">
        {label} <span className="text-red-700">*</span>
      </p>
    </div>
  );
}

function PhotoPreview({ photo, onRemove }: { photo: Photo; onRemove: () => void }) {
  if (photo.status === "error") {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl bg-red-50 p-2 text-center text-xs text-red-800 ring-1 ring-red-200">
        {photo.message}
        <button type="button" onClick={onRemove} className="underline">Remove</button>
      </div>
    );
  }
  const src = photo.status === "done" ? photo.url : photo.preview;
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-stone-100 ring-1 ring-border">
      {/* eslint-disable-next-line @next/next/no-img-element -- local previews and blob: URLs */}
      <img src={src} alt="" className={`h-full w-full object-cover ${photo.status === "uploading" ? "opacity-50" : ""}`} />
      {photo.status === "uploading" ? (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-medium">Uploading…</span>
      ) : (
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white hover:bg-black/80"
        >
          Remove
        </button>
      )}
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {subtitle && <p className="mb-4 mt-0.5 text-sm text-muted">{subtitle}</p>}
      {!subtitle && <div className="mb-4" />}
      {children}
    </section>
  );
}

function Field({
  label,
  error,
  hint,
  optional,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </span>
      {children}
      {error ? <p className="text-sm text-red-700">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </label>
  );
}

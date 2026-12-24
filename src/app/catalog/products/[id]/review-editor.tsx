"use client";

import { variantLabel } from "@/lib/variants";
import { useId, useRef, useState, useTransition } from "react";
import { ANGLE_LABEL, CATALOG_REQUIRED_ANGLES, MAX_CATALOG_PHOTOS, type ANGLES } from "@/lib/product-input";
import { matchPhotoFile } from "@/lib/photo-names";
import { uploadPhoto } from "@/lib/upload-client";
import {
  publishProduct,
  removeCatalogImage,
  returnForCorrections,
  saveCatalogDetails,
  uploadCatalogImage,
  copySellerPhoto,
  type ActionResult,
} from "./actions";
import { MadeByUsField, madeByUsPayload, type MadeByUsValue } from "@/components/made-by-us-field";

type Angle = (typeof ANGLES)[number];

/** Angles the catalog admin can pick for an added photo. */
const ADD_ANGLES: Angle[] = ["RIGHT", "LEFT", "ANGLED", "BACK", "DETAIL", "OTHER"];
type Image = {
  id: string;
  url: string;
  angle: string;
  kind: "ORIGINAL" | "CATALOG";
  /** Seller photos: resolution of the stored full-size original, if kept. */
  original?: { width: number; height: number; sizeBytes: number } | null;
};
type Variant = {
  id: string;
  sku: string;
  colorName: string;
  sizeLabel: string;
  colorHex: string;
  stock: { branch: string; quantity: number }[];
  images: Image[];
};
export type ReviewProduct = {
  id: string;
  sku: string;
  status: string;
  name: string;
  categoryId: string;
  type: string;
  size: string;
  material: string;
  description: string;
  madeByUs: boolean;
  productionDays: number | null;
  variants: Variant[];
};

const input =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-stone-50 disabled:text-muted";
const btn = "rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60";

export function ReviewEditor({
  product,
  categories,
  afterDetails,
}: {
  product: ReviewProduct;
  categories: { id: string; name: string }[];
  /** Extra cards shown under the details (master admin: sizes and prices). */
  afterDetails?: React.ReactNode;
}) {
  const editable = product.status === "PENDING_REVIEW" || product.status === "PUBLISHED";

  return (
    <div className="max-w-5xl space-y-8">
      <DetailsCard product={product} categories={categories} editable={editable} />
      {afterDetails}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Photos</h2>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-muted">
            <li>
              <strong>Download all photos</strong> — a zip with one folder for this product, a sub-folder per colour, and
              the seller&apos;s full-resolution originals named by colour and angle.
            </li>
            <li>
              Edit them (e.g. with AI): make the front a <strong>white background</strong> photo and make a{" "}
              <strong>room view</strong>. Keep the angle word in each file name (front, room, right, left, angled, detail).
            </li>
            <li>
              <strong>Upload edited photos</strong> — pick all the edited files at once; each goes into its slot by name.
              You can also upload into a single slot, or use a seller photo as-is.
            </li>
            <li>
              When every colour has its white background and room view (2 to {MAX_CATALOG_PHOTOS} catalog photos), publish.
              The website only shows catalog photos. Publishing deletes the seller&apos;s full-resolution originals to save
              space, so download them first if you still need them.
            </li>
          </ol>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <a
            href={`/api/products/${product.id}/photos`}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong"
          >
            ⬇ Download all photos (.zip)
          </a>
          {editable && <BulkUpload product={product} />}
        </div>
        {product.variants.map((v) => (
          <VariantPhotos key={v.id} productId={product.id} variant={v} editable={editable} />
        ))}
      </section>

      {product.status === "PENDING_REVIEW" && <DecisionCard product={product} />}
    </div>
  );
}

// ─────────────────────────── Details ───────────────────────────

function DetailsCard({
  product,
  categories,
  editable,
}: {
  product: ReviewProduct;
  categories: { id: string; name: string }[];
  editable: boolean;
}) {
  const [form, setForm] = useState({
    name: product.name,
    categoryId: product.categoryId,
    type: product.type,
    size: product.size,
    material: product.material,
    description: product.description,
    variants: product.variants.map((v) => ({ id: v.id, colorName: v.colorName, colorHex: v.colorHex })),
  });
  const [made, setMade] = useState<MadeByUsValue>({ madeByUs: product.madeByUs, days: product.productionDays ? String(product.productionDays) : "" });
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const fields = result && !result.ok ? (result.fields ?? {}) : {};
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setResult(null);
  };

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold">Catalog details</h2>
      <p className="mb-4 text-sm text-muted">Check the category and attributes, and refine the seller&apos;s suggested name.</p>
      <fieldset disabled={!editable || pending} className="grid gap-4 sm:grid-cols-2">
        <Field label="Product name" error={fields.name} className="sm:col-span-2">
          <input className={input} value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Category" error={fields.categoryId}>
          <select className={input} value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Type" error={fields.type}>
          <input className={input} value={form.type} maxLength={60} onChange={(e) => set({ type: e.target.value })} />
        </Field>
        <Field label="Size" error={fields.size}>
          <input className={input} value={form.size} maxLength={60} onChange={(e) => set({ size: e.target.value })} placeholder="W x D x H cm" />
        </Field>
        <Field label="Material" error={fields.material}>
          <input className={input} value={form.material} maxLength={80} onChange={(e) => set({ material: e.target.value })} />
        </Field>
        <Field label="Description" error={fields.description} className="sm:col-span-2">
          <textarea className={`${input} min-h-20`} value={form.description} maxLength={1000} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <MadeByUsField
            value={made}
            onChange={(v) => {
              setMade(v);
              setResult(null);
            }}
            errors={{ madeByUs: fields.madeByUs, productionDays: fields.productionDays }}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <span className="text-sm font-medium">Colour names</span>
          {form.variants.map((v, i) => (
            <div key={v.id} className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Colour swatch"
                value={v.colorHex}
                onChange={(e) => set({ variants: form.variants.map((x, j) => (j === i ? { ...x, colorHex: e.target.value } : x)) })}
                className="h-[42px] w-14 cursor-pointer rounded-lg border border-border bg-surface p-1"
              />
              <input
                className={input}
                value={v.colorName}
                maxLength={40}
                aria-label="Colour name"
                onChange={(e) => set({ variants: form.variants.map((x, j) => (j === i ? { ...x, colorName: e.target.value } : x)) })}
              />
              {product.variants[i]?.sizeLabel && (
                <span className="whitespace-nowrap text-sm text-muted">{product.variants[i].sizeLabel}</span>
              )}
            </div>
          ))}
        </div>
      </fieldset>
      {editable && (
        <div className="mt-4 flex items-center justify-end gap-3">
          {result?.ok && <span className="text-sm text-emerald-700">Saved.</span>}
          {result && !result.ok && <span className="text-sm text-red-700">{result.error}</span>}
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setResult(await saveCatalogDetails(product.id, { ...form, ...madeByUsPayload(made) })))}
            className={`${btn} border border-border hover:bg-brand-soft`}
          >
            {pending ? "Saving…" : "Save details"}
          </button>
        </div>
      )}
    </section>
  );
}

// ─────────────────────────── Photos ───────────────────────────

function VariantPhotos({ productId, variant, editable }: { productId: string; variant: Variant; editable: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // which slot is working
  const [addAngle, setAddAngle] = useState<Angle>("RIGHT");
  const [, start] = useTransition();

  const sellerPhotos = variant.images.filter((i) => i.kind === "ORIGINAL");
  const catalogPhotos = variant.images.filter((i) => i.kind === "CATALOG");
  const catalog = (angle: string) => catalogPhotos.find((i) => i.angle === angle);
  const isRequired = (i: Image) => CATALOG_REQUIRED_ANGLES.some((a) => a.angle === i.angle);
  const catalogExtras = catalogPhotos.filter((i) => !isRequired(i));
  const requiredReady = CATALOG_REQUIRED_ANGLES.filter((a) => catalog(a.angle)).length;
  const full = catalogPhotos.length >= MAX_CATALOG_PHOTOS;
  const ready = requiredReady === CATALOG_REQUIRED_ANGLES.length;

  function run(slot: string, fn: () => Promise<ActionResult>) {
    setError(null);
    setBusy(slot);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error);
      setBusy(null);
    });
  }

  async function upload(slot: string, angle: Angle, file: File) {
    setError(null);
    setBusy(slot);
    try {
      const up = await uploadPhoto(file);
      run(slot, () => uploadCatalogImage(productId, variant.id, angle, up.id));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  const downloadHref = (img: Image) => `/api/products/${productId}/photos?image=${img.id}`;
  const label = (angle: string) => ANGLE_LABEL[angle] ?? angle;

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: variant.colorHex }} />
          {variantLabel(variant)}
          <span className="font-mono text-xs font-normal text-muted">{variant.sku}</span>
        </h3>
        <span className="text-xs text-muted">
          Stock: {variant.stock.map((s) => `${s.branch} ${s.quantity}`).join(" · ") || "none"} ·{" "}
          <span className={ready ? "font-medium text-emerald-700" : "font-medium text-amber-700"}>
            {catalogPhotos.length}/{MAX_CATALOG_PHOTOS} catalog photos{ready ? "" : " · white background and room view needed"}
          </span>
        </span>
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">{error}</p>}

      {sellerPhotos.length > 0 && (
        <div className="mb-6">
          <p className="mb-1.5 text-sm font-medium">From the seller</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {sellerPhotos.map((img) => (
              <div key={img.id} className="space-y-1">
                <Thumb label={label(img.angle)} image={img} downloadHref={downloadHref(img)} />
                {editable && (
                  <button
                    type="button"
                    disabled={busy !== null || full}
                    onClick={() => run(img.id, () => copySellerPhoto(productId, variant.id, img.id))}
                    className="text-left text-xs text-muted hover:text-brand hover:underline disabled:opacity-50"
                  >
                    {busy === img.id ? "Adding…" : "Use as-is"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="mb-1.5 text-sm font-medium">
        Catalog photos <span className="font-normal text-muted">(at least {CATALOG_REQUIRED_ANGLES.length}, up to {MAX_CATALOG_PHOTOS})</span>
      </p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {CATALOG_REQUIRED_ANGLES.map((a) => {
          const cat = catalog(a.angle);
          const slot = `req-${a.angle}`;
          const sellerFront = a.angle === "FRONT" ? sellerPhotos.find((i) => i.angle === "FRONT") : undefined;
          return (
            <div key={a.angle} className="space-y-2">
              <Thumb
                label={`${a.label} *`}
                image={cat}
                busy={busy === slot}
                highlight
                onRemove={editable && cat ? () => run(slot, () => removeCatalogImage(productId, cat.id)) : undefined}
              />
              {editable && (
                <div className="flex flex-col gap-1">
                  <FileButton
                    label={cat ? "Replace with edited photo" : "Upload edited photo"}
                    disabled={busy !== null || (!cat && full)}
                    onFile={(f) => upload(slot, a.angle, f)}
                  />
                  {sellerFront && !cat && (
                    <button
                      type="button"
                      disabled={busy !== null || full}
                      onClick={() => run(slot, () => copySellerPhoto(productId, variant.id, sellerFront.id, "FRONT"))}
                      className="text-left text-xs text-muted hover:text-brand hover:underline disabled:opacity-50"
                    >
                      Use seller front photo as-is
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {catalogExtras.map((img) => (
          <Thumb
            key={img.id}
            label={label(img.angle)}
            image={img}
            highlight
            busy={busy === img.id}
            onRemove={editable ? () => run(img.id, () => removeCatalogImage(productId, img.id)) : undefined}
          />
        ))}
        {editable && !full && (
          <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-2">
            <select
              aria-label="Photo type"
              value={addAngle}
              onChange={(e) => setAddAngle(e.target.value as Angle)}
              className="w-full rounded-md border border-border bg-surface px-2 py-1 text-xs"
            >
              {ADD_ANGLES.map((a) => (
                <option key={a} value={a}>
                  {label(a)}
                </option>
              ))}
            </select>
            <FileButton label={busy === "extra" ? "Uploading…" : "+ Add photo"} disabled={busy !== null} onFile={(f) => upload("extra", addAngle, f)} />
          </div>
        )}
      </div>
    </div>
  );
}

function Thumb({
  label,
  image,
  downloadHref,
  busy,
  highlight,
  onRemove,
}: {
  label: string;
  image?: Image;
  downloadHref?: string;
  busy?: boolean;
  highlight?: boolean;
  onRemove?: () => void;
}) {
  return (
    <div className="space-y-1">
      <div
        className={`relative aspect-square overflow-hidden rounded-lg ${
          image ? "bg-stone-100 ring-1 ring-border" : `border-2 border-dashed ${highlight ? "border-amber-300 bg-amber-50/50" : "border-border"}`
        }`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
          <img src={image.url} alt={label} className={`h-full w-full object-contain ${busy ? "opacity-40" : ""}`} />
        ) : (
          <span className="flex h-full items-center justify-center p-2 text-center text-xs text-muted">
            {busy ? "Working…" : highlight ? "Needed" : "Not uploaded"}
          </span>
        )}
        {busy && image && <span className="absolute inset-0 flex items-center justify-center text-xs font-medium">Working…</span>}
        {onRemove && image && !busy && (
          <button
            type="button"
            onClick={onRemove}
            className="absolute right-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white hover:bg-black/80"
          >
            Remove
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-1 text-xs">
        <span className="text-muted">
          {label}
          {image?.kind === "ORIGINAL" && (
            <span className="block text-[10px]">
              {image.original ? `${image.original.width}×${image.original.height} original` : "reduced size only"}
            </span>
          )}
        </span>
        {image && downloadHref && (
          <a href={downloadHref} className="text-brand hover:underline" title="Full-resolution original">
            Download
          </a>
        )}
        {image && !downloadHref && (
          <a href={image.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
            View
          </a>
        )}
      </div>
    </div>
  );
}

function FileButton({ label, disabled, onFile }: { label: string; disabled: boolean; onFile: (f: File) => void }) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => ref.current?.click()}
        className="text-left text-xs font-medium text-brand hover:underline disabled:opacity-50"
      >
        {label}
      </button>
      <input
        id={id}
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

// ─────────────────────────── Bulk upload ───────────────────────────

type BulkRow = { file: string; status: "working" | "done" | "error"; message: string };

/** Uploads many edited files at once, putting each in its colour/angle slot by file name. */
function BulkUpload({ product }: { product: ReviewProduct }) {
  const ref = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [running, setRunning] = useState(false);
  const variants = product.variants.map((v) => ({ id: v.id, colorName: v.colorName }));
  const colourOf = (id: string) => product.variants.find((v) => v.id === id)?.colorName ?? "";

  async function handle(files: File[]) {
    setRunning(true);
    // Work out slots first; two files for the same required slot is a mistake worth flagging.
    const plan = files.map((file) => ({ file, match: matchPhotoFile(file.name, variants) }));
    const seen = new Set<string>();
    const initial: BulkRow[] = plan.map(({ file, match }) => {
      if ("error" in match) return { file: file.name, status: "error", message: `Skipped — ${match.error}.` };
      const key = `${match.variantId}:${match.angle}`;
      if (match.angle !== "DETAIL" && seen.has(key)) {
        return { file: file.name, status: "error", message: "Skipped — another file is already going into this slot." };
      }
      seen.add(key);
      return { file: file.name, status: "working", message: `${colourOf(match.variantId)} · ${ANGLE_LABEL[match.angle]}…` };
    });
    setRows(initial);

    // One at a time keeps the server and slow connections happy.
    for (const [i, { file, match }] of plan.entries()) {
      if (initial[i].status === "error" || "error" in match) continue;
      let row: BulkRow;
      try {
        const up = await uploadPhoto(file);
        const res = await uploadCatalogImage(product.id, match.variantId, match.angle, up.id);
        row = res.ok
          ? { file: file.name, status: "done", message: `${colourOf(match.variantId)} · ${ANGLE_LABEL[match.angle]}` }
          : { file: file.name, status: "error", message: res.error };
      } catch (e) {
        row = { file: file.name, status: "error", message: (e as Error).message };
      }
      setRows((rs) => rs.map((r, j) => (j === i ? row : r)));
    }
    setRunning(false);
  }

  const done = rows.filter((r) => r.status === "done").length;
  return (
    <div className="min-w-0 flex-1">
      <button
        type="button"
        disabled={running}
        onClick={() => ref.current?.click()}
        className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-60"
      >
        {running ? "Uploading…" : "⬆ Upload edited photos"}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) handle(files);
        }}
      />
      {rows.length > 0 && (
        <div className="mt-3 rounded-lg border border-border bg-surface p-3 text-sm">
          <p className="mb-2 font-medium">
            {running ? "Uploading…" : `${done} of ${rows.length} photo${rows.length > 1 ? "s" : ""} placed`}
          </p>
          <ul className="space-y-1">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className={r.status === "done" ? "text-emerald-700" : r.status === "error" ? "text-red-700" : "text-muted"}>
                  {r.status === "done" ? "✓" : r.status === "error" ? "✗" : "…"}
                </span>
                <span className="break-all font-mono text-xs leading-5">{r.file}</span>
                <span className="text-muted">→ {r.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────── Decision ───────────────────────────

function DecisionCard({ product }: { product: ReviewProduct }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const missing = product.variants.filter(
    (v) => CATALOG_REQUIRED_ANGLES.some((a) => !v.images.some((i) => i.kind === "CATALOG" && i.angle === a.angle)),
  );

  const act = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res && !res.ok) setError(res.error);
    });

  return (
    <section className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
        <h2 className="font-semibold">Approve & publish</h2>
        <p className="mt-1 text-sm text-muted">
          Makes the product visible on the website and in every branch&apos;s stock list. Save any detail changes first. The seller&apos;s
          full-resolution originals are then deleted for good; smaller copies stay.
        </p>
        {missing.length > 0 && (
          <p className="mt-2 text-sm text-amber-800">
            White background or room view still needed for: {missing.map((v) => v.colorName).join(", ")}.
          </p>
        )}
        <button
          type="button"
          disabled={pending || missing.length > 0}
          onClick={() => act(() => publishProduct(product.id))}
          className={`${btn} mt-4 bg-emerald-700 text-white hover:bg-emerald-800`}
        >
          {pending ? "Working…" : "Publish product"}
        </button>
      </div>

      <div className="rounded-2xl border border-red-200 bg-red-50/40 p-5">
        <h2 className="font-semibold">Return for corrections</h2>
        <p className="mt-1 text-sm text-muted">The seller sees your note and must fix and resubmit.</p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          placeholder="e.g. Back photo is blurry; size looks like inches — please give cm."
          className={`${input} mt-3 min-h-20`}
          aria-label="Note to seller"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => act(() => returnForCorrections(product.id, note))}
          className={`${btn} mt-3 border border-red-300 bg-white text-red-800 hover:bg-red-50`}
        >
          Return to seller
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200 md:col-span-2">
          {error}
        </p>
      )}
    </section>
  );
}

function Field({ label, error, className = "", children }: { label: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </label>
  );
}

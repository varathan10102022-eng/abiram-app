"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/format";
import { buildImportPlan, fileKey, matchPhotoNames, parseCsv, type ImportContext, type ImportProduct } from "@/lib/product-import";
import { uploadPhoto } from "@/lib/upload-client";
import { variantLabel } from "@/lib/variants";
import { importProducts, type ImportPhoto, type ImportResult } from "./actions";

type Status = "ready" | "skip" | "error";
const statusOf = (p: ImportProduct): Status => (p.existingSku ? "skip" : p.errors.length ? "error" : "ready");

export function ImportForm(ctx: ImportContext) {
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null);
  const [csvError, setCsvError] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0); // remounts the file pickers after a clean import
  const [, startTransition] = useTransition();

  const nameMap = useMemo(() => matchPhotoNames(photos.map((f) => f.name)), [photos]);
  const fileByKey = useMemo(() => new Map(photos.map((f) => [fileKey(f.name), f])), [photos]);
  const plan = useMemo(
    () => (csv ? buildImportPlan(parseCsv(csv.text), ctx, new Set(nameMap.keys())) : null),
    [csv, ctx, nameMap],
  );

  // Thumbnails for the preview.
  const thumbs = useMemo(() => new Map(photos.map((f) => [fileKey(f.name), URL.createObjectURL(f)])), [photos]);
  useEffect(() => () => thumbs.forEach((u) => URL.revokeObjectURL(u)), [thumbs]);
  const thumbFor = (img: string) => thumbs.get(nameMap.get(fileKey(img)) ?? "");

  const ready = plan?.products.filter((p) => statusOf(p) === "ready") ?? [];
  const skipped = plan?.products.filter((p) => statusOf(p) === "skip") ?? [];
  const failing = plan?.products.filter((p) => statusOf(p) === "error") ?? [];
  const newCategories = [...new Set(ready.filter((p) => !p.categoryId).map((p) => p.categoryName))];

  async function pickCsv(file: File | undefined) {
    setResult(null);
    setCsvError("");
    if (!file) return setCsv(null);
    if (/\.(xlsx|xls|ods)$/i.test(file.name)) {
      setCsv(null);
      return setCsvError("This is an Excel file. In Google Sheets choose File → Download → Comma-separated values (.csv).");
    }
    setCsv({ name: file.name, text: await file.text() });
  }

  async function runImport() {
    if (!csv || ready.length === 0) return;
    setBusy(true);
    setResult(null);

    // Upload only the photos the importable products use.
    const needed = [...new Set(ready.flatMap((p) => p.images.map((i) => nameMap.get(fileKey(i))!)))];
    const uploaded: ImportPhoto[] = [];
    let done = 0;
    const queue = [...needed];
    const worker = async () => {
      for (let key = queue.shift(); key; key = queue.shift()) {
        const file = fileByKey.get(key)!;
        try {
          const { id } = await uploadPhoto(file);
          uploaded.push({ name: file.name, uploadId: id });
        } catch (e) {
          uploaded.push({ name: file.name, error: e instanceof Error ? e.message : "upload failed" });
        }
        setProgress(`Uploading photos… ${++done} of ${needed.length}`);
      }
    };
    setProgress(`Uploading photos… 0 of ${needed.length}`);
    await Promise.all([worker(), worker(), worker()]);

    setProgress("Saving products…");
    startTransition(async () => {
      try {
        const res = await importProducts(csv.text, uploaded);
        setResult(res);
        if (res.ok && res.failed.length === 0) {
          setCsv(null);
          setPhotos([]);
          setResetKey((k) => k + 1);
        }
      } catch {
        setResult({ ok: false, error: "Import failed. Check your connection and try again." });
      } finally {
        setBusy(false);
        setProgress("");
      }
    });
  }

  const input = "block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand";

  return (
    <div className="space-y-6">
      {result && <ResultBox result={result} />}

      <div className="grid gap-4 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">1. Sheet (.csv)</span>
          <input
            key={`csv-${resetKey}`}
            type="file"
            accept=".csv,text/csv,.xlsx,.xls"
            disabled={busy}
            onChange={(e) => pickCsv(e.target.files?.[0])}
            className={input}
          />
          {csv && <span className="block text-xs text-muted">{csv.name}</span>}
          {csvError && <span className="block text-xs text-red-700">{csvError}</span>}
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">2. Photos (select all at once)</span>
          <input
            key={`photos-${resetKey}`}
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            onChange={(e) => {
              setResult(null);
              setPhotos(Array.from(e.target.files ?? []));
            }}
            className={input}
          />
          {photos.length > 0 && <span className="block text-xs text-muted">{photos.length} photo{photos.length === 1 ? "" : "s"} selected</span>}
        </label>
      </div>

      {plan && plan.fileErrors.length > 0 && (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
          <p className="font-medium">This sheet can&apos;t be read:</p>
          <ul className="mt-1 list-disc pl-5">
            {plan.fileErrors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        </div>
      )}

      {plan && plan.products.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
            <div className="text-sm">
              <p>
                <b className="text-emerald-700">{ready.length} ready</b> ({ready.reduce((n, p) => n + p.variants.length, 0)} colours / sizes)
                {failing.length > 0 && <> · <b className="text-red-700">{failing.length} with problems</b> (not imported)</>}
                {skipped.length > 0 && <> · <b className="text-muted">{skipped.length} already exist</b> (skipped)</>}
              </p>
              {newCategories.length > 0 && (
                <p className="mt-1 text-amber-800">New categor{newCategories.length === 1 ? "y" : "ies"} will be created: {newCategories.join(", ")}</p>
              )}
              {photos.length === 0 && <p className="mt-1 text-amber-800">Select the photos to finish checking.</p>}
            </div>
            <div className="flex items-center gap-3">
              {progress && <span className="text-sm text-muted">{progress}</span>}
              <button
                type="button"
                onClick={runImport}
                disabled={busy || ready.length === 0}
                className="rounded-lg bg-brand px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy ? "Importing…" : `Import ${ready.length} product${ready.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
                <tr>
                  <th className="px-3 py-2">Photo</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Colours &amp; stock</th>
                  <th className="px-3 py-2 text-right">Price</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {plan.products.map((p, i) => {
                  const st = statusOf(p);
                  const thumb = p.images[0] ? thumbFor(p.images[0]) : undefined;
                  return (
                    <tr key={i} className={st === "error" ? "bg-red-50/60" : st === "skip" ? "opacity-60" : ""}>
                      <td className="px-3 py-2 align-top">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt="" className="h-14 w-14 rounded-lg object-cover" />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-brand-soft text-xs text-muted">no photo</div>
                        )}
                      </td>
                      <td className="px-3 py-2 align-top">
                        <p className="font-medium">{p.name || "—"}</p>
                        <p className="text-xs text-muted">
                          {p.categoryName}
                          {!p.categoryId && p.categoryName && " (new)"} · row{p.rows.length > 1 ? "s" : ""} {p.rows.join(", ")}
                        </p>
                        {p.errors.length > 0 && (
                          <ul className="mt-1 list-disc pl-4 text-xs text-red-700">
                            {p.errors.map((e, j) => <li key={j}>{e}</li>)}
                          </ul>
                        )}
                      </td>
                      <td className="px-3 py-2 align-top">
                        {p.variants.map((v) => (
                          <p key={v.row} className="whitespace-nowrap">
                            {variantLabel(v)}
                            {p.pricedBySize && Number.isFinite(v.sellingPrice) && (
                              <span className="tabular-nums"> · {formatINR(v.sellingPrice)}</span>
                            )}{" "}
                            <span className="text-xs text-muted">
                              {plan.branchColumns.map((b) => `${b.branchName} ${v.qty[b.branchId] ?? 0}`).join(" · ")}
                            </span>
                          </p>
                        ))}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right align-top tabular-nums">
                        {p.pricedBySize && <span className="text-xs text-muted">from </span>}
                        {Number.isFinite(p.sellingPrice) ? formatINR(p.sellingPrice) : "—"}
                        {Number.isFinite(p.mrp) && p.mrp > p.sellingPrice && (
                          <span className="block text-xs text-muted line-through">{formatINR(p.mrp)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 align-top">
                        {st === "ready" && <span className="text-emerald-700">Ready</span>}
                        {st === "error" && <span className="text-red-700">Fix in sheet</span>}
                        {st === "skip" && <span className="text-muted">Already exists ({p.existingSku})</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function ResultBox({ result }: { result: ImportResult }) {
  if (!result.ok) {
    return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">{result.error}</p>;
  }
  return (
    <div className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
      <p className="font-medium">
        Imported {result.created.length} product{result.created.length === 1 ? "" : "s"}
        {result.skipped.length > 0 && `, skipped ${result.skipped.length} that already exist`}.{" "}
        {result.created.length > 0 && (
          <Link href="/admin/stock" className="underline">
            Open stock sheet
          </Link>
        )}
      </p>
      {result.created.length > 0 && (
        <p className="text-xs">{result.created.map((c) => `${c.sku} ${c.name}`).join(" · ")}</p>
      )}
      {result.failed.length > 0 && (
        <div className="rounded-lg bg-white/70 p-3 text-red-800">
          <p className="font-medium">Not imported — fix and import again:</p>
          <ul className="mt-1 list-disc pl-5">
            {result.failed.map((f, i) => (
              <li key={i}>
                {f.name}: {f.errors.join(" ")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

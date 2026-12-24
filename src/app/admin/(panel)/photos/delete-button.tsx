"use client";

import { useState, useTransition } from "react";
import { deleteOldPhotos } from "./actions";

export function DeleteOldPhotos({ files, bytes, size }: { files: number; bytes: number; size: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const photos = `${files} old photo${files === 1 ? "" : "s"}`;
  return (
    <div className="mb-8">
      {files > 0 && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!confirm(`Permanently delete ${photos} (${size})?\n\nThe full-size seller photos can't be brought back. Website photos stay as they are.`)) return;
            setResult(null);
            start(async () => setResult(await deleteOldPhotos(files, bytes)));
          }}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
        >
          {pending ? "Deleting…" : `Delete ${photos} (${size})`}
        </button>
      )}
      {result && (
        <p role="status" className={`mt-2 text-sm ${result.ok ? "text-emerald-800" : "text-red-700"}`}>{result.message}</p>
      )}
    </div>
  );
}

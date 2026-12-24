"use client";

/** One block of the PDF report: a numbered figure with its main value and a detail line. */
export type ReportFigure = { title: string; main: string; sub?: string };
export type ReportDoc = {
  shop: string;
  branch: string;
  heading: string; // "Daily report · Mon, 7 Dec 2026"
  figures: ReportFigure[];
  note?: string;
  footer: string; // "Generated 7 Dec 2026, 6:57 pm by …"
};

const W = 1240; // A4 at 150 dpi
const H = 1754;
const BRAND = "#7a2806";
const ACCENT = "#b3814a";
const SOFT = "#f4e8dc";
const INK = "#2b1d14";
const MUTED = "#7a6a5e";
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

/** Draws the report on an A4 page. The browser's own fonts draw ₹ and Tamil names properly. */
function draw(doc: ReportDoc) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header band
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, 0, W, 220);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 220, W, 8);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 54px ${FONT}`;
  ctx.fillText(doc.shop.toUpperCase(), 90, 105);
  ctx.font = `400 34px ${FONT}`;
  ctx.fillStyle = "#f3dcc4";
  ctx.fillText(doc.branch, 90, 165);

  // Heading
  ctx.fillStyle = INK;
  ctx.font = `600 46px ${FONT}`;
  ctx.fillText(doc.heading, 90, 330);

  // Figures: 2 × 2 cards
  const gap = 40;
  const cw = (W - 180 - gap) / 2;
  const ch = 250;
  doc.figures.forEach((f, i) => {
    const x = 90 + (i % 2) * (cw + gap);
    const y = 390 + Math.floor(i / 2) * (ch + gap);
    ctx.fillStyle = SOFT;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 24);
    ctx.fill();
    ctx.fillStyle = MUTED;
    ctx.font = `500 30px ${FONT}`;
    ctx.fillText(`${i + 1}. ${f.title}`, x + 36, y + 62);
    ctx.fillStyle = BRAND;
    ctx.font = `700 76px ${FONT}`;
    ctx.fillText(f.main, x + 36, y + 155);
    if (f.sub) {
      ctx.fillStyle = MUTED;
      ctx.font = `400 26px ${FONT}`;
      wrap(ctx, f.sub, cw - 72).slice(0, 2).forEach((l, j) => ctx.fillText(l, x + 36, y + 200 + j * 34));
    }
  });

  const y = 390 + 2 * (ch + gap) + 30;
  if (doc.note) {
    ctx.fillStyle = INK;
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText("Note", 90, y);
    ctx.font = `400 30px ${FONT}`;
    wrap(ctx, doc.note, W - 180).slice(0, 8).forEach((l, j) => ctx.fillText(l, 90, y + 50 + j * 42));
  }

  ctx.fillStyle = ACCENT;
  ctx.fillRect(90, H - 150, W - 180, 3);
  ctx.fillStyle = MUTED;
  ctx.font = `400 26px ${FONT}`;
  ctx.fillText(doc.footer, 90, H - 100);
  return canvas;
}

/** Wraps one JPEG in a single-page PDF (A4), with no PDF library. */
function jpegToPdf(jpeg: Uint8Array) {
  const enc = new TextEncoder();
  const pw = 595.28; // A4 in points
  const ph = 841.89;
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (b: Uint8Array | string) => {
    const bytes = typeof b === "string" ? enc.encode(b) : b;
    parts.push(bytes);
    size += bytes.length;
  };
  const obj = (n: number, body: () => void) => {
    offsets[n] = size;
    push(`${n} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push("\nendstream");
  });
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));

  const xref = size;
  push(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** The report as a PDF file, ready to share or download. */
export async function makeReportPdf(doc: ReportDoc, fileName: string) {
  const canvas = draw(doc);
  const jpegBlob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Couldn't draw the report."))), "image/jpeg", 0.92));
  const pdf = jpegToPdf(new Uint8Array(await jpegBlob.arrayBuffer()));
  return new File([pdf], fileName, { type: "application/pdf" });
}

/**
 * Phones: opens the share sheet (WhatsApp, Gmail…) with the PDF attached. Where the browser can't
 * share files (most computers), downloads it instead.
 */
export async function shareOrDownload(file: File, title: string) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared" as const;
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled" as const;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded" as const;
}

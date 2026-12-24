import sharp from "sharp";
import { readPhoto } from "@/lib/storage";

/**
 * A product photo as JPEG: /photo/products/…/x.jpg serves /media/products/…/x.webp converted.
 * For WhatsApp — its link previews and shared files work best with JPEG.
 */
export async function GET(_request: Request, ctx: RouteContext<"/photo/[...path]">) {
  const { path } = await ctx.params;
  const last = path.at(-1);
  if (!last?.endsWith(".jpg")) return new Response("Not found", { status: 404 });
  const segments = [...path.slice(0, -1), last.replace(/\.jpg$/, ".webp")];

  const source = await readPhoto(segments);
  if (!source) return new Response("Not found", { status: 404 });

  const jpg = await sharp(source).resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
  });
}

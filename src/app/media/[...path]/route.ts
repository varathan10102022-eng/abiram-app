import sharp from "sharp";
import { readPhoto } from "@/lib/storage";

const SMALL_SIDE = 640; // px: sharp on a phone's two-column cards

/**
 * Serves uploaded photos; ?size=small gives the copy for cards and lists. File names are random
 * UUIDs and never change, so browsers and Vercel's CDN keep the answer for a year: only the first
 * visitor waits for the photo to come out of storage.
 */
export async function GET(request: Request, ctx: RouteContext<"/media/[...path]">) {
  const { path } = await ctx.params;
  if (!path.at(-1)?.endsWith(".webp")) return new Response("Not found", { status: 404 });

  let photo = await readPhoto(path);
  if (!photo) return new Response("Not found", { status: 404 });
  if (new URL(request.url).searchParams.get("size") === "small") {
    photo = await sharp(photo).resize({ width: SMALL_SIDE, height: SMALL_SIDE, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  }

  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

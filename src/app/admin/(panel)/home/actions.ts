"use server";

import { refresh } from "next/cache";
import type { HomeBlockKey, HomeSection } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { BLOCK_DEFAULTS, BLOCK_INFO, ITEM_COUNTS, getHomeBlocks } from "@/lib/home-blocks";

type Result = { ok: true } | { ok: false; error: string };
const SECTIONS: HomeSection[] = ["TOP", "LOVED"];
const MAX_PICKS = 24;

export async function addHomePick(section: HomeSection, productId: string): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  if (!SECTIONS.includes(section)) return { ok: false, error: "Unknown section." };
  const product = await db.product.findUnique({ where: { id: String(productId) }, select: { id: true, status: true } });
  if (!product || product.status !== "PUBLISHED") return { ok: false, error: "Only products on the website can be added." };
  const count = await db.homePick.count({ where: { section } });
  if (count >= MAX_PICKS) return { ok: false, error: `Up to ${MAX_PICKS} products per section.` };
  const last = await db.homePick.findFirst({ where: { section }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  await db.homePick.upsert({
    where: { section_productId: { section, productId: product.id } },
    create: { section, productId: product.id, sortOrder: (last?.sortOrder ?? -1) + 1 },
    update: {},
  });
  refresh();
  return { ok: true };
}

export async function removeHomePick(id: string): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  await db.homePick.deleteMany({ where: { id: String(id) } });
  refresh();
  return { ok: true };
}

/** Moves a pick one place up (-1) or down (+1) within its section. */
export async function moveHomePick(id: string, dir: -1 | 1): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  const pick = await db.homePick.findUnique({ where: { id: String(id) } });
  if (!pick) return { ok: false, error: "Already removed. Reload the page." };
  const list = await db.homePick.findMany({ where: { section: pick.section }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const i = list.findIndex((p) => p.id === pick.id);
  const j = i + (dir === -1 ? -1 : 1);
  if (j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((p, n) => db.homePick.update({ where: { id: p.id }, data: { sortOrder: n } })));
  refresh();
  return { ok: true };
}

// ───────────── Layout: which blocks show, their order and wording ─────────────

const blockInput = z.object({
  visible: z.boolean(),
  title: z.string().trim().max(80, { error: "Keep the heading under 80 characters." }),
  subtitle: z.string().trim().max(160, { error: "Keep the line under 160 characters." }),
  buttonText: z.string().trim().max(30, { error: "Keep the button under 30 characters." }),
  itemCount: z.number().int().refine((n) => (ITEM_COUNTS as readonly number[]).includes(n) || n === 0),
  autoFill: z.boolean(),
});
export type BlockInput = z.infer<typeof blockInput>;
type FormResult = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

function issues(e: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[String(i.path[0])] ??= i.message;
  return fields;
}

/** Saves one block's settings; any field left out keeps its current value. */
export async function saveHomeBlock(key: HomeBlockKey, patch: Partial<BlockInput>): Promise<FormResult> {
  await requireRole("MASTER_ADMIN");
  const blocks = await getHomeBlocks();
  const current = blocks.find((b) => b.key === key);
  if (!current) return { ok: false, error: "Unknown block." };
  const parsed = blockInput.safeParse({ ...current, ...patch });
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fields: issues(parsed.error) };
  const d = parsed.data;
  if (BLOCK_INFO[key].title && !d.title) return { ok: false, error: "Please check the highlighted fields.", fields: { title: "Write a heading." } };
  const data = { ...d, sortOrder: blocks.indexOf(current) };
  await db.homeBlock.upsert({ where: { key }, create: { key, ...data }, update: data });
  refresh();
  return { ok: true };
}

/** Puts a block back to its original wording (keeps whether it shows and where). */
export async function resetHomeBlockText(key: HomeBlockKey): Promise<FormResult> {
  const d = BLOCK_DEFAULTS.find((b) => b.key === key);
  if (!d) return { ok: false, error: "Unknown block." };
  return saveHomeBlock(key, { title: d.title, subtitle: d.subtitle, buttonText: d.buttonText });
}

export async function moveHomeBlock(key: HomeBlockKey, dir: -1 | 1): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  const blocks = await getHomeBlocks();
  const i = blocks.findIndex((b) => b.key === key);
  const j = i + (dir === -1 ? -1 : 1);
  if (i < 0 || j < 0 || j >= blocks.length) return { ok: true };
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  await db.$transaction(
    blocks.map((b, n) => {
      const { key: k, ...rest } = b;
      return db.homeBlock.upsert({ where: { key: k }, create: { key: k, ...rest, sortOrder: n }, update: { sortOrder: n } });
    }),
  );
  refresh();
  return { ok: true };
}

// ───────────── Offer banners (the carousel) ─────────────

const day = z.string().refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), { error: "Choose a date." });
const offerInput = z.object({
  id: z.string(),
  title: z.string().trim().min(2, { error: "Write the offer headline." }).max(80, { error: "Keep the headline under 80 characters." }),
  subtitle: z.string().trim().max(160, { error: "Keep the line under 160 characters." }),
  buttonText: z.string().trim().max(30, { error: "Keep the button under 30 characters." }),
  linkUrl: z
    .string()
    .trim()
    .max(300)
    .refine((s) => s === "" || (s.startsWith("/") && !s.startsWith("//")) || /^https:\/\/\S+$/.test(s), {
      error: "Use a page of this website (starting with /) or a full https:// link.",
    }),
  imageUrl: z.string().trim().max(300),
  startsOn: day,
  endsOn: day,
  isActive: z.boolean(),
});
export type OfferInput = z.infer<typeof offerInput>;

async function knownPhoto(url: string) {
  if (!url.startsWith("/media/")) return false;
  const rel = url.slice("/media/".length);
  return Boolean(
    (await db.mediaUpload.findFirst({ where: { path: rel }, select: { id: true } })) ||
      (await db.productImage.findFirst({ where: { url }, select: { id: true } })),
  );
}

export async function saveOffer(raw: OfferInput): Promise<FormResult> {
  await requireRole("MASTER_ADMIN");
  const parsed = offerInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fields: issues(parsed.error) };
  const d = parsed.data;
  if (d.imageUrl && !(await knownPhoto(d.imageUrl))) {
    return { ok: false, error: "Please check the highlighted fields.", fields: { imageUrl: "Upload the photo again." } };
  }
  if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) {
    return { ok: false, error: "Please check the highlighted fields.", fields: { endsOn: "Ends before it starts." } };
  }
  const data = {
    title: d.title,
    subtitle: d.subtitle || null,
    buttonText: d.buttonText || null,
    linkUrl: d.linkUrl || null,
    imageUrl: d.imageUrl || null,
    // Dates are Indian dates: an offer runs from the start of its first day to the end of its last.
    startsAt: d.startsOn ? new Date(`${d.startsOn}T00:00:00+05:30`) : null,
    endsAt: d.endsOn ? new Date(`${d.endsOn}T23:59:59+05:30`) : null,
    isActive: d.isActive,
  };
  if (d.id) {
    const found = await db.offer.updateMany({ where: { id: d.id }, data });
    if (found.count === 0) return { ok: false, error: "This banner was deleted. Reload the page." };
  } else {
    const last = await db.offer.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    await db.offer.create({ data: { ...data, sortOrder: (last?.sortOrder ?? -1) + 1 } });
  }
  refresh();
  return { ok: true };
}

export async function deleteOffer(id: string): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  await db.offer.deleteMany({ where: { id: String(id) } });
  refresh();
  return { ok: true };
}

export async function moveOffer(id: string, dir: -1 | 1): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  const list = await db.offer.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = list.findIndex((o) => o.id === id);
  const j = i + (dir === -1 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((o, n) => db.offer.update({ where: { id: o.id }, data: { sortOrder: n } })));
  refresh();
  return { ok: true };
}

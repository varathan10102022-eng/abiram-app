/**
 * Copies every file in ./uploads to private Amazon S3 under the same relative key.
 * Existing objects are skipped. Uses the EC2 IAM role for authentication.
 *
 * Run from the project folder:
 *   npx tsx scripts/upload-photos-to-s3.ts
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

const ROOT = path.join(process.cwd(), "uploads");
const BUCKET = process.env.S3_BUCKET_NAME ?? "";
const REGION = process.env.AWS_REGION ?? "ap-south-1";

const s3 = new S3Client({ region: REGION });

const TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
  heic: "image/heic",
};

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(abs);
    else if (entry.isFile()) yield abs;
  }
}

async function exists(key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "$metadata" in error
    ) {
      const metadata = (error as { $metadata?: { httpStatusCode?: number } }).$metadata;
      if (metadata?.httpStatusCode === 404) return false;
    }
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      (error as { name?: string }).name === "NotFound"
    ) {
      return false;
    }
    throw error;
  }
}

async function main() {
  if (!BUCKET) {
    throw new Error("Set S3_BUCKET_NAME before running this script.");
  }

  const files: string[] = [];
  for await (const file of walk(ROOT)) files.push(file);

  console.log(`${files.length} files in ./uploads`);
  console.log(`Destination: s3://${BUCKET} (${REGION})`);

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;

  const queue = [...files];

  async function worker() {
    for (let abs = queue.shift(); abs; abs = queue.shift()) {
      const key = path.relative(ROOT, abs).split(path.sep).join("/");
      const ext = key.split(".").pop()?.toLowerCase() ?? "";

      try {
        if (await exists(key)) {
          skipped++;
          continue;
        }

        await s3.send(
          new PutObjectCommand({
            Bucket: BUCKET,
            Key: key,
            Body: await readFile(abs),
            ContentType: TYPES[ext] ?? "application/octet-stream",
            CacheControl: "public, max-age=31536000",
          }),
        );

        uploaded++;
        if (uploaded % 25 === 0) console.log(`  ${uploaded} uploaded…`);
      } catch (error) {
        failed++;
        console.error(
          `  ✗ ${key}: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, worker));

  console.log(`Done: ${uploaded} uploaded, ${skipped} already there, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

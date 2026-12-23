import "server-only";
import { del, put } from "@vercel/blob";
import { customAlphabet } from "nanoid";

export const COVER_MAX_BYTES = 1_500_000;
const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
const suffix = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 8);

/** Stores a cover photo publicly and returns its URL. The browser has already resized it. */
export async function storeCoverFile(drawId: string, body: ArrayBuffer, type: string): Promise<string> {
  const ext = TYPES[type];
  if (!ext) throw Object.assign(new Error("Use a JPEG, PNG or WebP picture."), { status: 415 });
  if (body.byteLength === 0 || body.byteLength > COVER_MAX_BYTES) throw Object.assign(new Error("That picture is too large."), { status: 413 });
  const blob = await put(`covers/${drawId}-${suffix()}.${ext}`, Buffer.from(body), {
    access: "public",
    contentType: type,
    cacheControlMaxAge: 60 * 60 * 24 * 365,
    addRandomSuffix: false,
  });
  return blob.url;
}

/** Best effort: an orphaned file is harmless, so failures are only logged. */
export async function removeCoverFile(url: string | null | undefined) {
  if (!url) return;
  try {
    await del(url);
  } catch (e) {
    console.error("cover delete failed", e);
  }
}

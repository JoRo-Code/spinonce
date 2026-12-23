import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import sharp from "sharp";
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

// ---- Cover from a link ------------------------------------------------------


const FETCH_MAX_BYTES = 10_000_000;

function isPrivate(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

class CoverError extends Error {
  status = 400;
}

/** Only public https hosts: the server must never be steered at internal addresses. */
async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new CoverError("That doesn't look like a link.");
  }
  if (u.protocol !== "https:") throw new CoverError("Use an https:// link to a picture.");
  if (u.username || u.password || (u.port && u.port !== "443")) throw new CoverError("That link isn't supported.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new CoverError("Couldn't find that website.");
  if (addrs.some((a) => isPrivate(a.address))) throw new CoverError("That link isn't supported.");
  return u;
}

/** Downloads a picture from a public link, re-encodes it (which also proves it's an image) and stores a copy. */
export async function coverFromUrl(drawId: string, raw: string): Promise<string> {
  let url = await checkUrl(raw);
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8", "user-agent": "SpinOnce cover fetcher" },
    }).catch(() => null);
    if (!res) throw new CoverError("Couldn't reach that link.");
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = await checkUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    break;
  }
  if (!res || !res.ok || !res.body) throw new CoverError("Couldn't download that picture. Some sites block it; try uploading it instead.");
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > FETCH_MAX_BYTES) throw new CoverError("That picture is too large.");

  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > FETCH_MAX_BYTES) {
      await reader.cancel();
      throw new CoverError("That picture is too large.");
    }
    chunks.push(value);
  }

  let jpeg: Buffer;
  try {
    jpeg = await sharp(Buffer.concat(chunks), { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84 })
      .toBuffer();
  } catch {
    throw new CoverError("That link isn't a picture. Copy the image's own address (right-click → Copy image address).");
  }
  return storeCoverFile(drawId, jpeg.buffer.slice(jpeg.byteOffset, jpeg.byteOffset + jpeg.byteLength) as ArrayBuffer, "image/jpeg");
}

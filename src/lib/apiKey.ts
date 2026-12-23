// Pure helpers for SpinOnce API keys (no Firestore). The raw key is shown to
// the host exactly once; only its SHA-256 is stored.
import { createHash, randomBytes } from "node:crypto";

export const API_KEY_PREFIX = "so_live_";
/** 32 random bytes as base64url = 43 characters, no padding. */
const KEY_RE = /^so_live_[A-Za-z0-9_-]{43}$/;

export function generateApiKey(): string {
  return API_KEY_PREFIX + randomBytes(32).toString("base64url");
}

export function isApiKeyFormat(key: string): boolean {
  return KEY_RE.test(key);
}

/** Hex SHA-256 of the full key. A 256-bit random key needs no salt or slow hash. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Safe-to-show start of a key, e.g. "so_live_Ab3xYz", so hosts can tell keys apart. */
export function displayPrefix(key: string): string {
  return key.slice(0, API_KEY_PREFIX.length + 6);
}

/** The token from an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null | undefined): string | null {
  const m = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return m ? m[1] : null;
}

export const KEY_NAME_MAX = 60;

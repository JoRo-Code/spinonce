import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { customAlphabet } from "nanoid";
import { adminDb } from "./admin";
import { ActionError } from "./actions";
import { KEY_NAME_MAX, displayPrefix, generateApiKey, hashApiKey, isApiKeyFormat } from "./apiKey";
import { MAX_ACTIVE_KEYS } from "./rateLimit";
import { consume } from "./rateLimitServer";

// Collection `apiKeys/{id}`: { ownerId, name, hash, prefix, createdAt, lastUsedAt, revokedAt }.
// Server-only (see firestore.rules); the raw key is never stored.

const newKeyId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 16);
const col = () => adminDb().collection("apiKeys");
const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

export type ApiKeyInfo = {
  id: string;
  name: string;
  prefix: string;
  createdAt: number | null;
  lastUsedAt: number | null;
};

/** The host's active keys, newest first. */
export async function listKeys(uid: string): Promise<ApiKeyInfo[]> {
  const snap = await col().where("ownerId", "==", uid).where("revokedAt", "==", null).get();
  return snap.docs
    .map((d) => {
      const x = d.data();
      return { id: d.id, name: x.name, prefix: x.prefix, createdAt: ms(x.createdAt), lastUsedAt: ms(x.lastUsedAt) };
    })
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** Creates a key and returns it in full; this is the only time the raw key exists outside the caller. */
export async function createKey(uid: string, rawName: unknown): Promise<ApiKeyInfo & { key: string }> {
  const name = typeof rawName === "string" ? rawName.trim().replace(/\s+/g, " ") : "";
  if (!name) throw new ActionError(400, "Give the key a name, e.g. “Claude on my laptop”.");
  if (name.length > KEY_NAME_MAX) throw new ActionError(400, `Key name is longer than ${KEY_NAME_MAX} characters.`);

  await consume(["keyCreate", uid]);
  const key = generateApiKey();
  const id = newKeyId();
  const db = adminDb();
  await db.runTransaction(async (tx) => {
    const active = await tx.get(col().where("ownerId", "==", uid).where("revokedAt", "==", null));
    if (active.size >= MAX_ACTIVE_KEYS)
      throw new ActionError(409, `You can have at most ${MAX_ACTIVE_KEYS} active keys. Revoke one first.`);
    tx.create(col().doc(id), {
      ownerId: uid,
      name,
      hash: hashApiKey(key),
      prefix: displayPrefix(key),
      createdAt: FieldValue.serverTimestamp(),
      lastUsedAt: null,
      revokedAt: null,
    });
  });
  return { id, name, prefix: displayPrefix(key), createdAt: Date.now(), lastUsedAt: null, key };
}

export async function revokeKey(uid: string, id: string): Promise<void> {
  if (!/^[a-z0-9]{6,40}$/.test(id)) throw new ActionError(404, "Key not found.");
  const ref = col().doc(id);
  await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()!.ownerId !== uid) throw new ActionError(404, "Key not found.");
    if (snap.data()!.revokedAt) return;
    tx.update(ref, { revokedAt: FieldValue.serverTimestamp() });
  });
}

/** Only touch lastUsedAt this often, so busy keys don't cost a write per request. */
const LAST_USED_GRANULARITY_MS = 60_000;

/** Resolves a raw bearer key to its owner, or null if unknown / revoked / malformed. */
export async function resolveKey(raw: string | null): Promise<{ keyId: string; ownerId: string } | null> {
  if (!raw || !isApiKeyFormat(raw)) return null;
  const snap = await col().where("hash", "==", hashApiKey(raw)).limit(1).get();
  const doc = snap.docs[0];
  if (!doc) return null;
  const d = doc.data();
  if (d.revokedAt || typeof d.ownerId !== "string") return null;
  const last = ms(d.lastUsedAt);
  if (!last || Date.now() - last > LAST_USED_GRANULARITY_MS) {
    await doc.ref.update({ lastUsedAt: FieldValue.serverTimestamp() }).catch((e) => console.error("lastUsedAt", e));
  }
  return { keyId: doc.id, ownerId: d.ownerId };
}

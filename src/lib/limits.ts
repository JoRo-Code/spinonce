import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { ActionError, sha256 } from "./actions";

/** Fixed-window counter in Firestore. Throws 429 when `max` is reached within `windowMs`. */
export async function hit(key: string, max: number, windowMs: number): Promise<void> {
  const window = Math.floor(Date.now() / windowMs);
  const ref = adminDb().collection("rateLimits").doc(sha256(`${key}:${windowMs}:${window}`));
  const count = await adminDb().runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).get("count") as number | undefined) ?? 0;
    if (n >= max) return n + 1;
    tx.set(ref, { count: n + 1, expireAt: new Date((window + 2) * windowMs), updatedAt: FieldValue.serverTimestamp() });
    return n + 1;
  });
  if (count > max) {
    const retry = Math.ceil(((window + 1) * windowMs - Date.now()) / 1000);
    throw new ActionError(429, `Too many new draws from here. Try again in ${Math.ceil(retry / 60)} min.`);
  }
}

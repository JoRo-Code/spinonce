import "server-only";
import { cache } from "react";
import { cert, getApps, initializeApp, applicationDefault, type App } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import type { Draw } from "./draw";

function app(): App {
  if (getApps().length) return getApps()[0];
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  return initializeApp({
    credential: b64 ? cert(JSON.parse(Buffer.from(b64, "base64").toString("utf8"))) : applicationDefault(),
    projectId,
  });
}

export const adminDb = () => getFirestore(app());

const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

/** Server-side read, used for page metadata, first paint and OG images. Memoised per request. */
export const getDrawAdmin = cache(async function getDrawAdmin(id: string): Promise<Draw | null> {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return null;
  try {
    const snap = await adminDb().collection("draws").doc(id).get();
    if (!snap.exists) return null;
    const d = snap.data()!;
    return {
      id, title: d.title ?? "", entries: d.entries ?? [], status: d.status,
      createdAt: ms(d.createdAt), updatedAt: ms(d.updatedAt), lockedAt: ms(d.lockedAt), scheduledAt: ms(d.scheduledAt),
      slices: d.slices, hash: d.hash, spunAt: ms(d.spunAt), result: d.result,
      theme: d.theme ?? null,
      cover: typeof d.cover === "string" ? d.cover : null,
      timeZone: typeof d.timeZone === "string" ? d.timeZone : null,
    };
  } catch (e) {
    console.error("getDrawAdmin failed", e);
    return null;
  }
});

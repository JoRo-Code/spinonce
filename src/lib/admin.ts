import "server-only";
import { cert, getApps, initializeApp, applicationDefault, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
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
export const adminAuth = () => getAuth(app());

const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

/** Server-side read, used for page metadata and OG images. */
export async function getDrawAdmin(id: string): Promise<Draw | null> {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return null;
  try {
    const snap = await adminDb().collection("draws").doc(id).get();
    if (!snap.exists) return null;
    const d = snap.data()!;
    return {
      id, ownerId: d.ownerId, title: d.title ?? "", entries: d.entries ?? [], status: d.status,
      createdAt: ms(d.createdAt), updatedAt: ms(d.updatedAt), lockedAt: ms(d.lockedAt),
      slices: d.slices, hash: d.hash, spunAt: ms(d.spunAt), result: d.result,
    };
  } catch (e) {
    console.error("getDrawAdmin failed", e);
    return null;
  }
}

/** Verifies the Firebase ID token in the Authorization header; returns the uid. */
export async function requireUid(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    return (await adminAuth().verifyIdToken(token)).uid;
  } catch {
    return null;
  }
}

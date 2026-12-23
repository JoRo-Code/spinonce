"use client";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore, Timestamp, type DocumentSnapshot } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import type { Draw } from "./draw";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

export const app = getApps().length ? getApp() : initializeApp(config);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);

const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

export function toDraw(snap: DocumentSnapshot): Draw | null {
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    id: snap.id,
    title: d.title ?? "",
    entries: d.entries ?? [],
    status: d.status,
    // Pending server timestamps read as null until the write is confirmed.
    createdAt: ms(d.createdAt),
    updatedAt: ms(d.updatedAt),
    lockedAt: ms(d.lockedAt),
    scheduledAt: ms(d.scheduledAt),
    slices: d.slices,
    hash: d.hash,
    spunAt: ms(d.spunAt),
    result: d.result,
    theme: d.theme ?? null,
    cover: typeof d.cover === "string" ? d.cover : null,
    timeZone: typeof d.timeZone === "string" ? d.timeZone : null,
  };
}

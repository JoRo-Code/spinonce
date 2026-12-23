import "server-only";
import { randomInt } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import {
  LEAD_MS, MIN_TURNS, SPIN_MS, buildSlices, hashList, normalizeEntries, rotationFor, validateEntries,
  type Entry, type SpinResult,
} from "./draw";

/** Error with an HTTP status, safe to show to the caller. */
export class ActionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** DRAFT → LOCKED. Freezes the list, computes slice order + SHA-256. Only the owner may do it. */
export async function lockDraw(id: string, uid: string): Promise<{ hash: string; slices: number }> {
  const ref = adminDb().collection("draws").doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    const d = snap.data()!;
    if (d.ownerId !== uid) throw new ActionError(403, "Only the host can lock this draw.");
    if (d.status !== "draft" || d.lockedAt) throw new ActionError(409, "This draw is already locked.");

    const entries = normalizeEntries((d.entries ?? []) as Entry[]);
    const errors = validateEntries(d.title ?? "", entries);
    if (errors.length) throw new ActionError(400, errors.join(" "));

    const slices = buildSlices(entries);
    const hash = await hashList(entries, slices);
    tx.update(ref, {
      entries,
      slices,
      hash,
      status: "locked",
      lockedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { hash, slices: slices.length };
  });
}

/** LOCKED → SPUN, exactly once. The winner is drawn here with a CSPRNG. */
export async function spinDraw(id: string, uid: string): Promise<SpinResult> {
  const ref = adminDb().collection("draws").doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    const d = snap.data()!;
    if (d.ownerId !== uid) throw new ActionError(403, "Only the host can spin this wheel.");
    if (d.status === "spun" || d.spunAt || d.result) throw new ActionError(409, "The wheel has already been spun.");
    if (d.status !== "locked" || !d.lockedAt || !d.hash) throw new ActionError(409, "Lock the list before spinning.");

    const slices: number[] = d.slices;
    // Every slice is equally likely, so each entry wins with weight / total.
    // node:crypto randomInt is a CSPRNG without modulo bias.
    const sliceIndex = randomInt(slices.length);
    const entryIndex = slices[sliceIndex];
    // Land somewhere inside the slice, never on an edge or the exact centre.
    const f = 0.12 + (randomInt(1_000_000) / 1_000_000) * 0.76;
    const turns = MIN_TURNS + randomInt(3);
    const result: SpinResult = {
      sliceIndex,
      entryIndex,
      name: d.entries[entryIndex].name,
      rotation: rotationFor(sliceIndex, slices.length, f, turns),
      spinMs: SPIN_MS,
      leadMs: LEAD_MS,
    };
    tx.update(ref, {
      result,
      status: "spun",
      spunAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return result;
  });
}

export function actionErrorResponse(e: unknown) {
  if (e instanceof ActionError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong." }, { status: 500 });
}

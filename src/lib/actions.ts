import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { customAlphabet } from "nanoid";
import { adminDb } from "./admin";
import {
  IMAGE_MAX_CHARS, isPalette, LEAD_MS, LIMITS, MIN_LEAD_MS, MIN_TURNS, SCHEDULE_MAX_AHEAD_MS, SCHEDULE_MIN_AHEAD_MS, SPIN_MS, buildSlices, hashList, isHex, normalizeEntries, rotationFor,
  validateEntries, type Entry, type SpinResult, type Theme,
} from "./draw";

/*
 * There are no user accounts. Whoever holds a draw's host key is its host.
 *   draws/{id}        public document (readable once locked; never client-writable)
 *   drawSecrets/{id}  { hostKeyHash, apiKeyId | null } — server-only
 * A draw created through MCP also records the API key that created it, so that
 * key can manage it. The host key is returned once at creation and never stored
 * in plain text.
 */

export class ActionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const newDrawId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 10);
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const draws = () => adminDb().collection("draws");
const secrets = () => adminDb().collection("drawSecrets");

// ---- Authorisation ---------------------------------------------------------

export async function isHost(id: string, hostKey: string | null | undefined): Promise<boolean> {
  if (!hostKey || hostKey.length > 200 || !/^[a-z0-9]{6,40}$/.test(id)) return false;
  const snap = await secrets().doc(id).get();
  const stored = snap.get("hostKeyHash") as string | undefined;
  if (!stored) return false;
  const a = Buffer.from(stored, "hex");
  const b = Buffer.from(sha256(hostKey), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function isApiKeyDraw(id: string, apiKeyId: string): Promise<boolean> {
  const snap = await secrets().doc(id).get();
  return snap.exists && snap.get("apiKeyId") === apiKeyId;
}

/** Throws 403 unless the request carries this draw's host key (x-host-key header). */
export async function requireHost(req: Request, id: string): Promise<void> {
  if (!(await isHost(id, req.headers.get("x-host-key")))) throw new ActionError(403, "This link can't manage this draw.");
}

// ---- Input sanitising ------------------------------------------------------

export function cleanEntries(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) throw new ActionError(400, "entries must be a list.");
  if (raw.length > LIMITS.entriesMax) throw new ActionError(400, `At most ${LIMITS.entriesMax} outcomes.`);
  return raw.map((e) => {
    const name = typeof e?.name === "string" ? e.name.trim().replace(/\s+/g, " ").slice(0, LIMITS.nameMax) : "";
    const weight = Number.isInteger(e?.weight) ? Math.min(LIMITS.weightMax, Math.max(0, e.weight)) : 1;
    const image =
      typeof e?.image === "string" && e.image.startsWith("data:image/") && e.image.length <= IMAGE_MAX_CHARS ? e.image : null;
    return { name, weight, image, color: isHex(e?.color) ? e.color : null };
  });
}

export function cleanTheme(raw: unknown): Theme {
  const t = (raw ?? {}) as Record<string, unknown>;
  return {
    palette: isPalette(t.palette) ? t.palette : null,
    accent: isHex(t.accent) ? t.accent : null,
    logo: typeof t.logo === "string" && t.logo.startsWith("data:image/") && t.logo.length <= IMAGE_MAX_CHARS ? t.logo : null,
  };
}

const cleanTitle = (t: unknown) => (typeof t === "string" ? t.slice(0, LIMITS.titleMax) : "");

// ---- Lifecycle -------------------------------------------------------------

export type DraftInput = { title?: unknown; entries?: unknown; theme?: unknown; scheduledAt?: unknown; timeZone?: unknown };

function cleanTimeZone(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: v }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** null clears the schedule; a number is server-time ms. Range is checked again when locking. */
function cleanSchedule(v: unknown): Timestamp | null {
  if (v === null || v === "" || v === undefined) return null;
  const n = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  if (!Number.isFinite(n) || n > Date.now() + SCHEDULE_MAX_AHEAD_MS) throw new ActionError(400, "That time doesn't look right.");
  return Timestamp.fromMillis(Math.round(n));
}

/** Creates a DRAFT. Returns the id and the host key (shown once). */
export async function createDraw(input: DraftInput, opts: { apiKeyId?: string } = {}) {
  const id = newDrawId();
  const hostKey = randomBytes(24).toString("base64url");
  const batch = adminDb().batch();
  batch.create(draws().doc(id), {
    title: cleanTitle(input.title),
    entries: input.entries === undefined ? [] : cleanEntries(input.entries),
    theme: cleanTheme(input.theme),
    status: "draft",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.create(secrets().doc(id), {
    hostKeyHash: sha256(hostKey),
    apiKeyId: opts.apiKeyId ?? null,
    createdAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return { id, hostKey };
}

/** Edits a DRAFT. Only the fields given are changed. */
export async function updateDraft(id: string, input: DraftInput): Promise<void> {
  const ref = draws().doc(id);
  await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    if (snap.get("status") !== "draft" || snap.get("lockedAt")) throw new ActionError(409, "This draw is locked and can't be changed.");
    const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (input.title !== undefined) patch.title = cleanTitle(input.title);
    if (input.entries !== undefined) patch.entries = cleanEntries(input.entries);
    if (input.theme !== undefined) patch.theme = cleanTheme(input.theme);
    if (input.scheduledAt !== undefined) patch.scheduledAt = cleanSchedule(input.scheduledAt);
    if (input.timeZone !== undefined) patch.timeZone = cleanTimeZone(input.timeZone);
    tx.update(ref, patch);
  });
}

/** Sets or clears a DRAFT's cover photo URL. Returns the previous one, so the caller can delete the file. */
export async function setCover(id: string, url: string | null): Promise<string | null> {
  const ref = draws().doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    if (snap.get("status") !== "draft" || snap.get("lockedAt")) throw new ActionError(409, "This draw is locked and can't be changed.");
    const prev = snap.get("cover");
    tx.update(ref, { cover: url, updatedAt: FieldValue.serverTimestamp() });
    return typeof prev === "string" ? prev : null;
  });
}

/** Deletes a DRAFT. Locked draws can never be deleted. */
export async function deleteDraft(id: string): Promise<string | null> {
  const ref = draws().doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    if (snap.get("status") !== "draft" || snap.get("lockedAt")) throw new ActionError(409, "Locked draws can't be deleted.");
    tx.delete(ref);
    tx.delete(secrets().doc(id));
    const cover = snap.get("cover");
    return typeof cover === "string" ? cover : null;
  });
}

/** DRAFT → LOCKED. Freezes the list, computes slice order + SHA-256. Caller must have authorised. */
export async function lockDraw(id: string): Promise<{ hash: string; slices: number }> {
  const ref = draws().doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    const d = snap.data()!;
    if (d.status !== "draft" || d.lockedAt) throw new ActionError(409, "This draw is already locked.");

    const entries = normalizeEntries((d.entries ?? []) as Entry[]);
    const errors = validateEntries(d.title ?? "", entries);
    if (errors.length) throw new ActionError(400, errors.join(" "));
    const at = d.scheduledAt instanceof Timestamp ? d.scheduledAt.toMillis() : null;
    if (at !== null && at < Date.now() + SCHEDULE_MIN_AHEAD_MS)
      throw new ActionError(400, "The scheduled time has to be at least a minute from now.");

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

/**
 * LOCKED → SPUN, exactly once. The winner is drawn here, at spin time, with a CSPRNG.
 * - mode "host": the host pressed Spin (caller has checked the host key). Refused before a scheduled time.
 * - mode "scheduled": anyone may trigger it, but only for a scheduled draw whose time has come.
 * For scheduled draws the animation is timed to start exactly at the scheduled moment.
 */
export async function spinDraw(id: string, mode: "host" | "scheduled" = "host"): Promise<SpinResult> {
  const ref = draws().doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    const d = snap.data()!;
    if (d.status === "spun" || d.spunAt || d.result) throw new ActionError(409, "The wheel has already been spun.");
    if (d.status !== "locked" || !d.lockedAt || !d.hash) throw new ActionError(409, "Lock the list before spinning.");

    const now = Date.now();
    const at = d.scheduledAt instanceof Timestamp ? d.scheduledAt.toMillis() : null;
    if (mode === "scheduled" && at === null) throw new ActionError(409, "This draw is spun by its host.");
    // Allow the trigger up to LEAD_MS early so the animation itself starts on the dot.
    if (at !== null && now < at - LEAD_MS) {
      const when = new Date(at).toISOString();
      throw new ActionError(425, `This draw spins automatically at ${when}.`);
    }
    const leadMs = at !== null ? Math.max(MIN_LEAD_MS, at - now) : LEAD_MS;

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
      leadMs,
    };
    tx.update(ref, {
      result,
      status: "spun",
      // Our own clock, so spunAt + leadMs is exactly the moment computed above.
      spunAt: Timestamp.fromMillis(now),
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

/** Best-effort client IP for rate limiting (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

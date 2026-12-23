import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { customAlphabet } from "nanoid";
import { adminDb, getDrawAdmin } from "../admin";
import { ActionError, lockDraw, spinDraw } from "../actions";
import { LIMITS, chances, parseList, type Draw, type DrawStatus, type Entry } from "../draw";
import { consume } from "../rateLimitServer";
import { SITE_URL } from "../site";

// Server-side draft editing for the MCP tools. Locking and spinning go
// through lib/actions.ts, the only place that may do either.

// Same alphabet and length as the dashboard, so links look the same.
const newId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 10);
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

export const publicUrl = (id: string) => `${SITE_URL}/d/${id}`;
export const editUrl = (id: string) => `${SITE_URL}/host/d/${id}`;

export type EntryInput = { name: string; weight: number };

/** Problems that make a draft invalid to save (looser than lock-time validation: may be short or untitled). */
export function draftProblems(title: string | undefined, entries: Entry[] | undefined): string[] {
  const errors: string[] = [];
  if (title !== undefined && title.length > LIMITS.titleMax) errors.push(`Title is longer than ${LIMITS.titleMax} characters.`);
  if (entries) {
    if (entries.length > LIMITS.entriesMax) errors.push(`At most ${LIMITS.entriesMax} different outcomes (got ${entries.length}).`);
    const seen = new Set<string>();
    entries.forEach((e, i) => {
      const name = e.name;
      if (!name) errors.push(`Entry ${i + 1} has no name.`);
      if (name.length > LIMITS.nameMax) errors.push(`"${name.slice(0, 20)}…" is longer than ${LIMITS.nameMax} characters.`);
      const key = name.toLocaleLowerCase();
      if (name && seen.has(key)) errors.push(`"${name}" appears more than once; merge it into one entry with a higher weight.`);
      seen.add(key);
      if (!Number.isInteger(e.weight) || e.weight < LIMITS.weightMin || e.weight > LIMITS.weightMax)
        errors.push(`"${name || i + 1}": weight must be a whole number from ${LIMITS.weightMin} to ${LIMITS.weightMax} (got ${e.weight}).`);
    });
  }
  return errors;
}

/** Builds the entry list from either a plain list or explicit entries, keeping pictures by name. */
function entriesFrom(input: { list?: string; entries?: EntryInput[] }, previous: Entry[]): Entry[] | undefined {
  if (input.list !== undefined && input.entries !== undefined)
    throw new ActionError(400, "Pass either `list` or `entries`, not both.");
  if (input.list !== undefined) return parseList(input.list, previous);
  if (input.entries !== undefined) {
    const prev = new Map(previous.map((e) => [e.name.trim().toLocaleLowerCase(), e]));
    return input.entries.map((e) => {
      const name = String(e.name ?? "").trim().replace(/\s+/g, " ");
      return { name, weight: e.weight, image: prev.get(name.toLocaleLowerCase())?.image ?? null };
    });
  }
  return undefined;
}

function check(title: string | undefined, entries: Entry[] | undefined) {
  const errors = draftProblems(title, entries);
  if (errors.length) throw new ActionError(400, errors.join(" "));
}

export async function createDraw(uid: string, input: { title: string; list?: string; entries?: EntryInput[] }) {
  const title = input.title.trim();
  const entries = entriesFrom(input, []) ?? [];
  check(title, entries);
  await consume(["drawCreate", uid]);
  const id = newId();
  await adminDb().collection("draws").doc(id).create({
    ownerId: uid,
    title,
    entries,
    status: "draft",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id, title, status: "draft" as const, outcomes: entries.length, editUrl: editUrl(id), publicUrl: publicUrl(id) };
}

export async function updateDraw(uid: string, id: string, input: { title?: string; list?: string; entries?: EntryInput[] }) {
  if (input.title === undefined && input.list === undefined && input.entries === undefined)
    throw new ActionError(400, "Nothing to update: pass title, list or entries.");
  if (!ID_RE.test(id)) throw new ActionError(404, "Draw not found.");
  await consume(["drawUpdate", uid]);
  const ref = adminDb().collection("draws").doc(id);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ActionError(404, "Draw not found.");
    const d = snap.data()!;
    if (d.ownerId !== uid) throw new ActionError(403, "Only the host can edit this draw.");
    if (d.status !== "draft" || d.lockedAt) throw new ActionError(409, "This draw is locked; its list can no longer change.");

    const title = input.title?.trim();
    const entries = entriesFrom(input, (d.entries ?? []) as Entry[]);
    check(title, entries);
    tx.update(ref, {
      ...(title !== undefined && { title }),
      ...(entries !== undefined && { entries }),
      updatedAt: FieldValue.serverTimestamp(),
    });
    const finalEntries: Entry[] = entries ?? d.entries ?? [];
    return {
      id,
      title: title ?? d.title ?? "",
      status: "draft" as const,
      entries: describeEntries(finalEntries),
      editUrl: editUrl(id),
    };
  });
}

const iso = (msv: number | null | undefined) => (msv ? new Date(msv).toISOString() : null);
const round2 = (n: number) => Math.round(n * 100) / 100;

function describeEntries(entries: Entry[]) {
  const pct = chances(entries);
  return entries.map((e, i) => ({ name: e.name, weight: e.weight, chancePercent: round2(pct[i]), hasPicture: !!e.image }));
}

function describe(d: Draw, uid: string) {
  return {
    id: d.id,
    title: d.title,
    status: d.status,
    isOwner: d.ownerId === uid,
    tickets: d.entries.reduce((a, e) => a + e.weight, 0),
    entries: describeEntries(d.entries),
    createdAt: iso(d.createdAt),
    lockedAt: iso(d.lockedAt),
    hash: d.hash ?? null,
    spunAt: iso(d.spunAt),
    result: d.result ? { winner: d.result.name, entryIndex: d.result.entryIndex, sliceIndex: d.result.sliceIndex } : null,
    publicUrl: publicUrl(d.id),
    ...(d.ownerId === uid && d.status === "draft" && { editUrl: editUrl(d.id) }),
  };
}

export async function getDraw(uid: string, id: string) {
  const d = await getDrawAdmin(id);
  // Drafts are private: to anyone else they look like they don't exist.
  if (!d || (d.status === "draft" && d.ownerId !== uid)) throw new ActionError(404, "Draw not found.");
  return describe(d, uid);
}

const LIST_MAX = 50;

export async function listDraws(uid: string, status?: DrawStatus) {
  let q = adminDb().collection("draws").where("ownerId", "==", uid);
  if (status) q = q.where("status", "==", status);
  const snap = await q.get();
  const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);
  const rows = snap.docs
    .map((s) => {
      const d = s.data();
      return {
        id: s.id,
        title: (d.title as string) || "Untitled draw",
        status: d.status as DrawStatus,
        outcomes: (d.entries ?? []).length as number,
        createdAt: ms(d.createdAt),
        winner: (d.result?.name as string | undefined) ?? null,
      };
    })
    .sort((a, b) => (b.createdAt ?? Infinity) - (a.createdAt ?? Infinity));
  return {
    total: rows.length,
    draws: rows.slice(0, LIST_MAX).map((r) => ({
      ...r,
      createdAt: iso(r.createdAt),
      publicUrl: publicUrl(r.id),
      ...(r.status === "draft" && { editUrl: editUrl(r.id) }),
    })),
  };
}

export async function lockDrawRated(uid: string, id: string) {
  await consume(["drawLock", uid]);
  const { hash, slices } = await lockDraw(id, uid);
  return { id, status: "locked" as const, hash, slices, publicUrl: publicUrl(id) };
}

export async function spinDrawRated(uid: string, id: string) {
  await consume(["drawSpin", uid]);
  const r = await spinDraw(id, uid);
  const seconds = Math.round((r.leadMs + r.spinMs) / 1000);
  return {
    id,
    status: "spun" as const,
    winner: r.name,
    publicUrl: publicUrl(id),
    note: `Everyone watching ${publicUrl(id)} sees the wheel spin live right now; it lands on the winner in about ${seconds} seconds (${r.leadMs} ms lead-in + ${r.spinMs} ms spin). Don't announce the winner before the wheel stops if people are watching.`,
  };
}

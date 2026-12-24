// Shared, dependency-free draw logic. Used by the browser (preview, wheel,
// verification) and by the server (lock + spin), so both always agree.

export type Entry = {
  name: string;
  weight: number;
  /** Optional small picture for this outcome, as a data URL (downscaled in the browser). */
  image?: string | null;
  /** Optional slice colour (#rrggbb); falls back to the palette. */
  color?: string | null;
};

/** Per-draw look. Everything is optional. */
export type Theme = {
  /** Slice colours for outcomes without their own colour. */
  palette?: PaletteName | null;
  /** Pointer and primary button. */
  accent?: string | null;
  /** Host logo as a small data URL. */
  logo?: string | null;
};

export type PaletteName = "soft" | "bold" | "mono";

export const PALETTES: Record<PaletteName, { label: string; colors: string[] }> = {
  soft: {
    label: "Soft",
    colors: ["#f6b8a8", "#a8d8c0", "#b3c8f5", "#f5d68e", "#d3bff2", "#9fd8df", "#f4bfd6", "#c9d79b", "#f2c9a2", "#b9bdf0"],
  },
  bold: {
    label: "Bold",
    colors: ["#ff5a4e", "#1fb58f", "#3d6bff", "#ffc233", "#8f5cff", "#12b0c8", "#ff6fae", "#7cb518", "#ff8f3d", "#5468ff"],
  },
  mono: {
    label: "Mono",
    colors: ["#151515", "#e9e9e9", "#5c5c5c", "#c4c4c4", "#2e2e2e", "#f5f5f5", "#8a8a8a", "#dadada"],
  },
};

export const DEFAULT_THEME = { palette: "soft" as PaletteName, accent: "#151515" };
export const ACCENT_PRESETS = ["#151515", "#ff5a4e", "#3d6bff", "#1f9d6b", "#7a5cff", "#e8a317"];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);
export const isPalette = (v: unknown): v is PaletteName => typeof v === "string" && v in PALETTES;

/** Relative luminance (WCAG) of #rrggbb. */
export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text colour that reads on top of a colour (#rrggbb or hsl(… l%)). */
export function inkOn(color: string): string {
  if (isHex(color)) return luminance(color) > 0.36 ? "#151515" : "#ffffff";
  const l = (color as string).match(/(\d+(?:\.\d+)?)%\)\s*$/);
  return l && parseFloat(l[1]) > 58 ? "#151515" : "#ffffff";
}

export function resolveTheme(t?: Theme | null) {
  return {
    palette: isPalette(t?.palette) ? t.palette : DEFAULT_THEME.palette,
    accent: isHex(t?.accent) ? t.accent : DEFAULT_THEME.accent,
    logo: typeof t?.logo === "string" && t.logo.startsWith("data:image/") ? t.logo : null,
  };
}
export type DrawStatus = "draft" | "locked" | "spun";

export type SpinResult = {
  sliceIndex: number;
  entryIndex: number;
  name: string;
  /** Final clockwise rotation of the wheel in degrees (includes full turns). */
  rotation: number;
  /** Animation length in ms. */
  spinMs: number;
  /** Delay between spunAt and the start of the animation, so every viewer starts together. */
  leadMs: number;
};

export type Draw = {
  id: string;
  title: string;
  entries: Entry[];
  status: DrawStatus;
  createdAt: number | null;
  updatedAt: number | null;
  lockedAt?: number | null;
  /** If set, the wheel spins automatically at this server time (ms). Frozen when the list is locked. */
  scheduledAt?: number | null;
  slices?: number[];
  hash?: string;
  spunAt?: number | null;
  result?: SpinResult;
  theme?: Theme | null;
  /** Host's photo for link previews (a public Blob URL). Frozen when locked. */
  cover?: string | null;
  /** IANA time zone the host scheduled in, so previews can say "20:00" in their time. */
  timeZone?: string | null;
};

export const LIMITS = {
  titleMax: 120,
  nameMax: 60,
  entriesMin: 2,
  entriesMax: 40,
  weightMin: 1,
  weightMax: 100,
};

/** Long enough for a slow, tense crawl past the last few slices. */
export const SPIN_MS = 13000;
export const LEAD_MS = 2500;
export const MIN_TURNS = 8;
/** Shortest lead time that still lets every viewer receive the result before the animation starts. */
export const MIN_LEAD_MS = 1500;
/** A scheduled time must be at least this far ahead when the list is locked. */
export const SCHEDULE_MIN_AHEAD_MS = 60_000;
export const SCHEDULE_MAX_AHEAD_MS = 366 * 24 * 3600_000;

/** Returns a list of problems; empty means the entry list can be locked. */
export function validateEntries(title: string, entries: Entry[]): string[] {
  const errors: string[] = [];
  if (!title.trim()) errors.push("Give the draw a title.");
  if (title.length > LIMITS.titleMax) errors.push(`Title is longer than ${LIMITS.titleMax} characters.`);
  if (entries.length < LIMITS.entriesMin) errors.push(`Add at least ${LIMITS.entriesMin} entries.`);
  if (entries.length > LIMITS.entriesMax) errors.push(`At most ${LIMITS.entriesMax} entries.`);
  const seen = new Set<string>();
  entries.forEach((e, i) => {
    const name = e.name.trim();
    if (!name) errors.push(`Entry ${i + 1} has no name.`);
    if (name.length > LIMITS.nameMax) errors.push(`Entry ${i + 1}: name is too long.`);
    const key = name.toLocaleLowerCase();
    if (name && seen.has(key)) errors.push(`"${name}" appears more than once.`);
    seen.add(key);
    if (!Number.isInteger(e.weight) || e.weight < LIMITS.weightMin || e.weight > LIMITS.weightMax)
      errors.push(`"${name || i + 1}" must appear between 1 and 100 times.`);
    if (e.image && (typeof e.image !== "string" || !e.image.startsWith("data:image/") || e.image.length > IMAGE_MAX_CHARS))
      errors.push(`"${name}": the picture is too large or not an image.`);
  });
  return errors;
}

export function normalizeEntries(entries: Entry[]): Entry[] {
  return entries.map((e) => ({
    name: e.name.trim(),
    weight: e.weight,
    image: e.image ?? null,
    color: isHex(e.color) ? e.color : null,
  }));
}

export const IMAGE_MAX_CHARS = 20_000;

/**
 * Turns a plain list (one line per ticket) into weighted outcomes: a name that
 * appears three times gets weight 3. Names match case-insensitively and keep
 * the first spelling and the order of first appearance. Pictures and other
 * per-outcome details are carried over from `previous` by name.
 */
/**
 * A line is a name, optionally followed by a ticket count: "Amalia, 13",
 * "Amalia; 13", "Amalia<TAB>13" (pasted from a spreadsheet) or "Amalia x13".
 */
const COUNT = /^(.*?)\s*(?:[,;\t]|\s[x×*])\s*(\d{1,4})$/;

export function parseLine(raw: string): { name: string; count: number } | null {
  const line = raw.replace(/[ \u00a0]+/g, " ").trim();
  if (!line) return null;
  const m = line.match(COUNT);
  if (m && m[1].trim()) return { name: m[1].trim(), count: parseInt(m[2], 10) };
  return { name: line, count: 1 };
}

export function parseList(text: string, previous: Entry[] = []): Entry[] {
  const prev = new Map(previous.map((e) => [e.name.trim().toLocaleLowerCase(), e]));
  const out = new Map<string, Entry>();
  for (const raw of text.split(/\r?\n/)) {
    const parsed = parseLine(raw);
    if (!parsed || parsed.count < 1) continue;
    const { name, count } = parsed;
    const key = name.toLocaleLowerCase();
    const hit = out.get(key);
    if (hit) hit.weight += count;
    else {
      const p = prev.get(key);
      out.set(key, { name, weight: count, image: p?.image ?? null, ...(p?.color ? { color: p.color } : {}) });
    }
  }
  return [...out.values()];
}

/** The list view of a set of outcomes: one line each, "Name, 13" when there's more than one ticket. */
export function listFromEntries(entries: Entry[]): string {
  return entries
    .filter((e) => e.weight > 0)
    .map((e) => (e.weight === 1 ? e.name : `${e.name}, ${e.weight}`))
    .join("\n");
}

/**
 * One slice per weight point, interleaved round-robin (A B C A B C …) until
 * weights run out. If the wheel would wrap with the same person on the last
 * and first slice, the last slice is swapped to a spot where it creates no
 * new neighbours of its own kind. Deterministic: the same list always gives
 * the same wheel, which is what the published hash covers.
 */
export function buildSlices(entries: Entry[]): number[] {
  const remaining = entries.map((e) => e.weight);
  const slices: number[] = [];
  let left = remaining.reduce((a, b) => a + b, 0);
  while (left > 0) {
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i] > 0) {
        slices.push(i);
        remaining[i]--;
        left--;
      }
    }
  }
  const n = slices.length;
  if (n > 2 && slices[0] === slices[n - 1]) {
    // Move the last slice somewhere else (swap with position j) if that does
    // not create more same-person neighbours than it removes.
    const before = sameNeighbours(slices);
    let best = -1;
    let bestCount = before;
    for (let j = n - 2; j >= 1; j--) {
      if (slices[j] === slices[n - 1]) continue;
      const t = slices.slice();
      [t[j], t[n - 1]] = [t[n - 1], t[j]];
      const c = sameNeighbours(t);
      if (c <= bestCount && (best === -1 || c < bestCount)) {
        best = j;
        bestCount = c;
        if (c < before) break;
      }
    }
    if (best !== -1) [slices[best], slices[n - 1]] = [slices[n - 1], slices[best]];
  }
  return slices;
}

/** Number of places where two neighbouring slices (circularly) belong to the same person. */
export function sameNeighbours(slices: number[]): number {
  let c = 0;
  for (let i = 0; i < slices.length; i++) if (slices[i] === slices[(i + 1) % slices.length]) c++;
  return slices.length > 1 ? c : 0;
}

/** The exact text that is hashed. Shown publicly so anyone can re-hash it. */
export function canonicalList(entries: Entry[], slices: number[]): string {
  return JSON.stringify({
    v: 1,
    entries: entries.map((e) => [e.name, e.weight]),
    slices,
  });
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashList(entries: Entry[], slices: number[]): Promise<string> {
  return sha256Hex(canonicalList(entries, slices));
}

// ---- Wheel geometry -------------------------------------------------------
// Slice i covers [i*s, (i+1)*s) degrees, measured clockwise from 12 o'clock.
// Rotating the wheel clockwise by R brings wheel-angle (-R mod 360) under the
// pointer at the top.

export function mod360(a: number) {
  return ((a % 360) + 360) % 360;
}

export function sliceUnderPointer(rotation: number, sliceCount: number): number {
  const s = 360 / sliceCount;
  return Math.min(sliceCount - 1, Math.floor(mod360(-rotation) / s));
}

/** Final rotation landing the pointer at fraction `f` (0..1) inside slice `index`. */
export function rotationFor(index: number, sliceCount: number, f: number, turns: number): number {
  const s = 360 / sliceCount;
  return turns * 360 + mod360(360 - (index + f) * s);
}

/**
 * Spin easing: a quick burst of speed, then a long crawl. The second half of the
 * time covers only the last ~4% of the distance, so the final slices tick past
 * one by one, and the wheel never sits frozen before it stops.
 *
 * Blend of a fast cubic (most of the distance, early) and a gentle quadratic
 * (the slow tail), both reaching 1 at t = 1 with zero speed.
 */
export function easeSpin(t: number) {
  const c = Math.min(1, Math.max(0, t));
  const fast = 1 - Math.pow(1 - Math.min(1, c / 0.5), 3);
  const tail = 1 - Math.pow(1 - c, 2);
  return 0.85 * fast + 0.15 * tail;
}

/** Wheel angle at `elapsed` ms into the animation. */
export function angleAt(elapsed: number, result: Pick<SpinResult, "rotation" | "spinMs">): number {
  return result.rotation * easeSpin(elapsed / result.spinMs);
}

// ---- Presentation ---------------------------------------------------------

export function colorFor(i: number, palette: PaletteName = DEFAULT_THEME.palette): string {
  const colors = PALETTES[palette].colors;
  if (i < colors.length) return colors[i];
  const hue = (i * 137.508) % 360; // golden angle keeps extra colours apart
  return palette === "mono" ? `hsl(0 0% ${20 + ((i * 37) % 70)}%)` : `hsl(${hue.toFixed(0)} ${palette === "bold" ? 75 : 60}% ${palette === "bold" ? 58 : 78}%)`;
}

/** The colour an outcome is drawn with. */
export function entryColor(entries: Entry[], i: number, palette?: PaletteName): string {
  const c = entries[i]?.color;
  return isHex(c) ? c : colorFor(i, palette);
}

export function chances(entries: Entry[]): number[] {
  const total = entries.reduce((a, e) => a + e.weight, 0) || 1;
  return entries.map((e) => (e.weight / total) * 100);
}

/** "A", "A and B", "A, B and 3 others" */
function namesLine(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

/** The text under a shared link: written to be read by people, not parsed by machines. */
export function shareDescription(rawTitle: string, names: string[], winner: string | null, spinTime: string | null): string {
  const title = /^the\s/i.test(rawTitle) ? rawTitle : `the ${rawTitle}`;
  if (winner) return `${winner} won ${title}! The wheel was spun once, live, while everyone watched. See the replay and the full list.`;
  const who = names.length ? `${namesLine(names)} ${names.length === 1 ? "is" : "are"} in the running. ` : "";
  const when = spinTime ? `The wheel spins live on ${spinTime.replace(/, (\d)/, " at $1")}` : "The wheel spins live";
  return `Who wins ${title}? ${who}${when}, and it can only be spun once.`;
}

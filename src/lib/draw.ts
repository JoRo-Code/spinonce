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

/** Per-draw look. Everything is optional; defaults are the ping-pong table. */
export type Theme = {
  /** Page background, must be dark enough for white text. */
  bg?: string | null;
  /** Pointer, buttons and highlights. */
  accent?: string | null;
  /** Host logo as a small data URL. */
  logo?: string | null;
};

export const DEFAULT_THEME = { bg: "#00463c", accent: "#ff6f59" };

export const BG_PRESETS = [
  { name: "Table", value: "#00463c" },
  { name: "Midnight", value: "#14163c" },
  { name: "Ocean", value: "#0b3954" },
  { name: "Plum", value: "#3b1d4a" },
  { name: "Brick", value: "#5a1f1b" },
  { name: "Charcoal", value: "#1e2124" },
];
export const ACCENT_PRESETS = ["#ff6f59", "#ffc857", "#e6f5c8", "#5bc0eb", "#ff9ecd", "#b8a1ff"];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

/** Relative luminance (WCAG) of #rrggbb. */
export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White text needs at least 4.5:1 against the background. */
export const darkEnough = (hex: string) => 1.05 / (luminance(hex) + 0.05) >= 4.5;

export function resolveTheme(t?: Theme | null) {
  return {
    bg: isHex(t?.bg) && darkEnough(t.bg) ? t.bg : DEFAULT_THEME.bg,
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
  slices?: number[];
  hash?: string;
  spunAt?: number | null;
  result?: SpinResult;
  theme?: Theme | null;
};

export const LIMITS = {
  titleMax: 120,
  nameMax: 60,
  entriesMin: 2,
  entriesMax: 40,
  weightMin: 1,
  weightMax: 100,
};

export const SPIN_MS = 9000;
export const LEAD_MS = 2500;
export const MIN_TURNS = 8;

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
export function parseList(text: string, previous: Entry[] = []): Entry[] {
  const prev = new Map(previous.map((e) => [e.name.trim().toLocaleLowerCase(), e]));
  const out = new Map<string, Entry>();
  for (const raw of text.split(/\r?\n/)) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const hit = out.get(key);
    if (hit) hit.weight++;
    else {
      const p = prev.get(key);
      out.set(key, { name, weight: 1, image: p?.image ?? null, ...(p?.color ? { color: p.color } : {}) });
    }
  }
  return [...out.values()];
}

/** The list view of a set of outcomes: each name repeated `weight` times. */
export function listFromEntries(entries: Entry[]): string {
  return entries.flatMap((e) => Array.from({ length: Math.max(0, e.weight) }, () => e.name)).join("\n");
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

export function easeOutQuart(t: number) {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 4);
}

/** Wheel angle at `elapsed` ms into the animation. */
export function angleAt(elapsed: number, result: Pick<SpinResult, "rotation" | "spinMs">): number {
  return result.rotation * easeOutQuart(elapsed / result.spinMs);
}

// ---- Presentation ---------------------------------------------------------

const PALETTE = [
  "#ff6f59", // coral
  "#e6f5c8", // lime-white
  "#ffc857", // gold
  "#5bc0eb", // sky
  "#b8a1ff", // lavender
  "#ff9ecd", // pink
  "#7ee0b5", // mint
  "#ff9f43", // orange
  "#4d7cfe", // blue
  "#f2d0a4", // sand
  "#e94f64", // rose
  "#2ec4b6", // teal
];

export function colorFor(i: number): string {
  if (i < PALETTE.length) return PALETTE[i];
  const hue = (i * 137.508) % 360; // golden angle keeps extra colours apart
  return `hsl(${hue.toFixed(0)} 70% ${i % 2 ? 62 : 72}%)`;
}

/** The colour an outcome is drawn with. */
export function entryColor(entries: Entry[], i: number): string {
  const c = entries[i]?.color;
  return isHex(c) ? c : colorFor(i);
}

export function chances(entries: Entry[]): number[] {
  const total = entries.reduce((a, e) => a + e.weight, 0) || 1;
  return entries.map((e) => (e.weight / total) * 100);
}

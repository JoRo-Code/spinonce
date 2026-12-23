// Rate-limit rules and the pure fixed-window math. The Firestore part lives in
// rateLimitServer.ts; this file has no dependencies so it can be unit-tested.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type RateRule = { limit: number; windowMs: number; what: string };

/** Every limit in one place. Subjects: "key" = API key id, "owner" = host uid. */
export const RATE_LIMITS = {
  /** Any MCP HTTP request, per API key. */
  mcpPerKey: { limit: 60, windowMs: MINUTE, what: "MCP requests per minute for this API key" },
  /** Any MCP HTTP request, per host across all their keys. */
  mcpPerOwner: { limit: 120, windowMs: MINUTE, what: "MCP requests per minute per account" },
  drawCreate: { limit: 30, windowMs: DAY, what: "draws created per day" },
  drawUpdate: { limit: 120, windowMs: HOUR, what: "draw updates per hour" },
  drawLock: { limit: 30, windowMs: HOUR, what: "draws locked per hour" },
  drawSpin: { limit: 10, windowMs: HOUR, what: "spins per hour" },
  keyCreate: { limit: 10, windowMs: HOUR, what: "API keys created per hour" },
} as const satisfies Record<string, RateRule>;

export type RateRuleName = keyof typeof RATE_LIMITS;

/** Not a rate but a cap: active (unrevoked) keys per host. */
export const MAX_ACTIVE_KEYS = 10;

export type Bucket = { windowStart: number; count: number };

export type TakeResult =
  | { ok: true; bucket: Bucket }
  | { ok: false; bucket: Bucket; retryAfterSec: number };

/**
 * Fixed window that starts at the first request after the previous window
 * ran out. Returns the bucket to store; on rejection the bucket is unchanged
 * (rejected calls don't count) and retryAfterSec says when the window resets.
 */
export function take(bucket: Bucket | null | undefined, rule: Pick<RateRule, "limit" | "windowMs">, now: number, cost = 1): TakeResult {
  const fresh = !bucket || !(now >= bucket.windowStart) || now >= bucket.windowStart + rule.windowMs;
  const cur: Bucket = fresh ? { windowStart: now, count: 0 } : { windowStart: bucket.windowStart, count: bucket.count };
  if (cur.count + cost > rule.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((cur.windowStart + rule.windowMs - now) / 1000));
    return { ok: false, bucket: cur, retryAfterSec };
  }
  return { ok: true, bucket: { windowStart: cur.windowStart, count: cur.count + cost } };
}

export class RateLimitError extends Error {
  constructor(public rule: RateRuleName, public retryAfterSec: number) {
    const r = RATE_LIMITS[rule];
    super(`Rate limit reached: at most ${r.limit} ${r.what}. Try again in ${formatWait(retryAfterSec)} (retry after ${retryAfterSec} s).`);
  }
}

export function formatWait(sec: number): string {
  if (sec < 90) return `${sec} seconds`;
  if (sec < 90 * 60) return `${Math.ceil(sec / 60)} minutes`;
  return `${Math.ceil(sec / 3600)} hours`;
}

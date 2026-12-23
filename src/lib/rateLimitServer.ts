import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { RATE_LIMITS, RateLimitError, take, type Bucket, type RateRuleName } from "./rateLimit";

// Buckets live in `rateLimits/{rule}:{subject}` (server-only in firestore.rules).
// `expireAt` lets a Firestore TTL policy clean up old buckets if one is set up.

/**
 * Counts one hit against every (rule, subject) pair atomically: either all
 * are counted or, if any is over its limit, none are and RateLimitError is
 * thrown with the longest wait.
 */
export async function consume(...checks: [RateRuleName, string][]): Promise<void> {
  const db = adminDb();
  const refs = checks.map(([rule, subject]) => db.collection("rateLimits").doc(`${rule}:${subject}`));
  await db.runTransaction(async (tx) => {
    const snaps = await tx.getAll(...refs);
    const now = Date.now();
    const results = checks.map(([rule], i) => {
      const d = snaps[i].data();
      const prev: Bucket | null = d ? { windowStart: Number(d.windowStart), count: Number(d.count) } : null;
      return { rule, res: take(prev, RATE_LIMITS[rule], now) };
    });
    const blocked = results.filter((r) => !r.res.ok);
    if (blocked.length) {
      const worst = blocked.reduce((a, b) =>
        (b.res.ok ? 0 : b.res.retryAfterSec) > (a.res.ok ? 0 : a.res.retryAfterSec) ? b : a);
      throw new RateLimitError(worst.rule, worst.res.ok ? 1 : worst.res.retryAfterSec);
    }
    results.forEach(({ rule, res }, i) => {
      tx.set(refs[i], {
        windowStart: res.bucket.windowStart,
        count: res.bucket.count,
        expireAt: Timestamp.fromMillis(res.bucket.windowStart + RATE_LIMITS[rule].windowMs),
      });
    });
  });
}

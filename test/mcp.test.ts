import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { API_KEY_PREFIX, bearerToken, displayPrefix, generateApiKey, hashApiKey, isApiKeyFormat } from "../src/lib/apiKey";
import { RATE_LIMITS, RateLimitError, take } from "../src/lib/rateLimit";

describe("API keys", () => {
  it("have the so_live_ prefix and 32 random bytes in base64url", () => {
    const k = generateApiKey();
    expect(k.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(k).toMatch(/^so_live_[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(k.slice(API_KEY_PREFIX.length), "base64url").length).toBe(32);
    expect(isApiKeyFormat(k)).toBe(true);
  });
  it("are unique", () => {
    const set = new Set(Array.from({ length: 200 }, generateApiKey));
    expect(set.size).toBe(200);
  });
  it("rejects malformed keys", () => {
    const k = generateApiKey();
    for (const bad of ["", k + "x", k.slice(0, -1), k.replace("so_live_", "so_test_"), k.slice(0, -1) + "=", " " + k])
      expect(isApiKeyFormat(bad)).toBe(false);
  });
  it("hashes with hex SHA-256 and shows only a short prefix", () => {
    const k = generateApiKey();
    expect(hashApiKey(k)).toBe(createHash("sha256").update(k).digest("hex"));
    expect(hashApiKey(k)).toMatch(/^[0-9a-f]{64}$/);
    expect(displayPrefix(k)).toBe(k.slice(0, 14));
    expect(displayPrefix(k).length).toBe(API_KEY_PREFIX.length + 6);
  });
  it("parses bearer headers", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("bearer  abc ")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken("Bearer a b")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});

describe("rate-limit window", () => {
  const rule = { limit: 3, windowMs: 60_000 };

  it("starts a window on the first hit and counts up to the limit", () => {
    let r = take(null, rule, 1000);
    expect(r).toEqual({ ok: true, bucket: { windowStart: 1000, count: 1 } });
    r = take(r.bucket, rule, 2000);
    r = take(r.bucket, rule, 3000);
    expect(r).toEqual({ ok: true, bucket: { windowStart: 1000, count: 3 } });
  });
  it("rejects over the limit without counting, with seconds until reset", () => {
    const r = take({ windowStart: 1000, count: 3 }, rule, 31_000);
    expect(r.ok).toBe(false);
    expect(r.bucket.count).toBe(3);
    if (!r.ok) expect(r.retryAfterSec).toBe(30);
  });
  it("rounds retry-after up and never returns 0", () => {
    const r1 = take({ windowStart: 0, count: 3 }, rule, 59_999);
    if (!r1.ok) expect(r1.retryAfterSec).toBe(1);
    const r2 = take({ windowStart: 0, count: 3 }, rule, 30_500);
    if (!r2.ok) expect(r2.retryAfterSec).toBe(30);
    expect(r1.ok || r2.ok).toBe(false);
  });
  it("resets exactly when the window ends", () => {
    expect(take({ windowStart: 0, count: 3 }, rule, 59_999).ok).toBe(false);
    expect(take({ windowStart: 0, count: 3 }, rule, 60_000)).toEqual({ ok: true, bucket: { windowStart: 60_000, count: 1 } });
  });
  it("treats a bucket from the future (clock skew) or garbage as a new window", () => {
    expect(take({ windowStart: 10_000_000, count: 3 }, rule, 5000)).toEqual({ ok: true, bucket: { windowStart: 5000, count: 1 } });
    expect(take({ windowStart: NaN, count: NaN }, rule, 5000)).toEqual({ ok: true, bucket: { windowStart: 5000, count: 1 } });
  });
  it("supports a cost above 1", () => {
    expect(take(null, rule, 0, 4).ok).toBe(false);
    expect(take({ windowStart: 0, count: 1 }, rule, 0, 2).ok).toBe(true);
  });
  it("has the agreed limits and readable errors", () => {
    expect(RATE_LIMITS.mcpPerKey).toMatchObject({ limit: 60, windowMs: 60_000 });
    expect(RATE_LIMITS.drawCreate).toMatchObject({ limit: 30, windowMs: 86_400_000 });
    expect(RATE_LIMITS.drawSpin).toMatchObject({ limit: 10, windowMs: 3_600_000 });
    expect(RATE_LIMITS.drawUpdate).toMatchObject({ limit: 120, windowMs: 3_600_000 });
    expect(RATE_LIMITS.keyCreate).toMatchObject({ limit: 10, windowMs: 3_600_000 });
    const e = new RateLimitError("drawSpin", 125);
    expect(e.message).toContain("10 spins per hour");
    expect(e.message).toContain("3 minutes");
    expect(e.retryAfterSec).toBe(125);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildSlices, sameNeighbours, rotationFor, sliceUnderPointer, angleAt,
  hashList, canonicalList, validateEntries,
} from "../src/lib/draw";

const w = (...ws: number[]) => ws.map((weight, i) => ({ name: "ABCDEFGHIJ"[i], weight }));

describe("buildSlices", () => {
  it("gives each entry as many slices as its weight", () => {
    const s = buildSlices(w(13, 12, 11, 11, 10));
    expect(s.length).toBe(57);
    [13, 12, 11, 11, 10].forEach((n, i) => expect(s.filter((x) => x === i).length).toBe(n));
  });
  it("interleaves round-robin", () => {
    expect(buildSlices(w(2, 2, 2))).toEqual([0, 1, 2, 0, 1, 2]);
  });
  it("avoids the same person on the last and first slice", () => {
    for (const ws of [[13, 12, 11, 11, 10], [3, 1, 1], [5, 4], [7, 7, 6]]) {
      const s = buildSlices(w(...ws));
      expect(s[0]).not.toBe(s[s.length - 1]);
    }
  });
  it("has no same-person neighbours for the spec example", () => {
    expect(sameNeighbours(buildSlices(w(13, 12, 11, 11, 10)))).toBe(0);
  });
  it("is deterministic", () => {
    expect(buildSlices(w(9, 4, 7))).toEqual(buildSlices(w(9, 4, 7)));
  });
});

describe("geometry", () => {
  it("lands inside the chosen slice for any index and fraction", () => {
    for (const n of [2, 7, 57, 400]) {
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 13))) {
        for (const f of [0.12, 0.5, 0.88]) {
          const r = rotationFor(i, n, f, 9);
          expect(sliceUnderPointer(r, n)).toBe(i);
          expect(r).toBeGreaterThanOrEqual(9 * 360);
          expect(angleAt(9000, { rotation: r, spinMs: 9000 })).toBeCloseTo(r, 6);
        }
      }
    }
  });
});

describe("hash", () => {
  it("matches sha256 of the canonical text", async () => {
    const e = w(2, 1);
    const s = buildSlices(e);
    expect(canonicalList(e, s)).toBe('{"v":1,"entries":[["A",2],["B",1]],"slices":[0,0,1]}');
    const { createHash } = await import("node:crypto");
    expect(await hashList(e, s)).toBe(createHash("sha256").update(canonicalList(e, s)).digest("hex"));
  });
});

describe("validateEntries", () => {
  it("rejects duplicates and bad weights", () => {
    expect(validateEntries("x", [{ name: "a", weight: 1 }, { name: "A ", weight: 101 }]).length).toBe(2);
    expect(validateEntries("x", w(1, 100))).toEqual([]);
  });
});

describe("dominant weights", () => {
  it("never makes neighbours worse than plain round-robin", () => {
    const s = buildSlices(w(10, 3, 2, 1));
    expect(s.length).toBe(16);
    expect(sameNeighbours(s)).toBeLessThan(7); // plain round-robin gives 7
    expect(s[0]).not.toBe(s[15]);
  });
});

import { parseList, listFromEntries } from "../src/lib/draw";
describe("parseList", () => {
  it("turns repeated lines into weight", () => {
    expect(parseList("oscar\njonas\n Jonas \n\nsophie\n")).toEqual([
      { name: "oscar", weight: 1, image: null },
      { name: "jonas", weight: 2, image: null },
      { name: "sophie", weight: 1, image: null },
    ]);
  });
  it("keeps pictures by name and round-trips", () => {
    const e = parseList("a\nb\nb", [{ name: "B", weight: 9, image: "data:image/webp;x" }]);
    expect(e[1].image).toBe("data:image/webp;x");
    expect(parseList(listFromEntries(e), e)).toEqual(e);
  });
});

import { listFromEntries as lfe, parseList as pl } from "../src/lib/draw";
describe("ticket counts in the list", () => {
  it("reads 'Name, 13', tabs, semicolons and x13", () => {
    const e = pl("Amalia, 13\nOscar\t4\nSara; 2\nLeo x3\nOscar");
    expect(e.map((x) => [x.name, x.weight])).toEqual([["Amalia", 13], ["Oscar", 5], ["Sara", 2], ["Leo", 3]]);
  });
  it("keeps names with numbers and skips zero", () => {
    expect(pl("Team 7\nBob, 0").map((x) => [x.name, x.weight])).toEqual([["Team 7", 1]]);
  });
  it("round-trips through the compact list", () => {
    const e = pl("A, 3\nB");
    expect(lfe(e)).toBe("A, 3\nB");
    expect(pl(lfe(e))).toEqual(e);
  });
});

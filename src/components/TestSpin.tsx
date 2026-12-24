"use client";
import { useMemo, useState } from "react";
import { entryColor, MIN_TURNS, rotationFor, SPIN_MS, type Entry, type PaletteName, type SpinResult } from "@/lib/draw";
import { usePrefersReducedMotion } from "@/lib/ui-hooks";
import { SpinStage } from "./SpinStage";
import { Confetti } from "./Confetti";
import { SoundToggle } from "./SoundToggle";

const TEST_LEAD_MS = 600;

/** A practice result, picked in the browser. Never used for a real draw. */
export function practiceResult(entries: Entry[], slices: number[]): SpinResult {
  const sliceIndex = Math.floor(Math.random() * slices.length);
  const entryIndex = slices[sliceIndex];
  const f = 0.12 + Math.random() * 0.76;
  const turns = MIN_TURNS + Math.floor(Math.random() * 3);
  return {
    sliceIndex,
    entryIndex,
    name: entries[entryIndex].name,
    rotation: rotationFor(sliceIndex, slices.length, f, turns),
    spinMs: SPIN_MS,
    leadMs: TEST_LEAD_MS,
  };
}

/**
 * The editor's wheel, with a practice spin. It runs only in this browser,
 * uses Math.random and saves nothing: the real draw is still spun once, on the server.
 */
export function TestSpin({
  entries, slices, palette, labels = { first: "Test spin", again: "Test again" }, note = "Test spin only. Nothing was saved.",
}: {
  entries: Entry[];
  slices: number[];
  palette?: PaletteName;
  labels?: { first: string; again: string };
  note?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [test, setTest] = useState<{ result: SpinResult; spunAt: number; key: string } | null>(null);
  const [burst, setBurst] = useState(0);
  const [spinning, setSpinning] = useState(false);
  // Any edit to the list puts the wheel back to its resting state.
  const listKey = useMemo(() => JSON.stringify([slices, entries.map((e) => e.name)]), [slices, entries]);
  const active = test && test.key === listKey ? test : null;
  const colors = useMemo(() => entries.map((_, i) => entryColor(entries, i, palette)), [entries, palette]);

  const spin = () => {
    if (slices.length < 1) return;
    setTest({ key: listKey, spunAt: Date.now(), result: practiceResult(entries, slices) });
  };

  const canSpin = entries.length >= 2 && !spinning;
  return (
    <>
      {!reduced && <Confetti fire={burst} colors={colors} />}
      <SpinStage
        key={active ? active.spunAt : "rest"}
        entries={entries}
        slices={slices}
        palette={palette}
        result={active?.result}
        spunAt={active?.spunAt}
        serverOffset={0}
        reducedMotion={reduced}
        onPhase={(p) => setSpinning(p === "countdown" || p === "spinning")}
        onLanded={() => setBurst((b) => b + 1)}
        after={<p className="fine">{note}</p>}
      />
      <div className="row test-spin-row">
        <button className="btn btn-ghost" onClick={spin} disabled={!canSpin}>
          {active ? labels.again : labels.first}
        </button>
        <SoundToggle />
      </div>
    </>
  );
}

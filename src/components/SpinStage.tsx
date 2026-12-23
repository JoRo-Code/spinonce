"use client";
import { useEffect, useRef, useState } from "react";
import { angleAt, entryColor, sliceUnderPointer, type Entry, type PaletteName, type SpinResult } from "@/lib/draw";
import { Wheel } from "./Wheel";
import { Avatar } from "./bits";

export type Phase = "waiting" | "countdown" | "spinning" | "done";

type Props = {
  entries: Entry[];
  slices: number[];
  palette?: PaletteName;
  result?: SpinResult;
  /** Server time (ms) the spin was committed. */
  spunAt?: number | null;
  /** Date.now() + offset = server time. */
  serverOffset: number;
  reducedMotion: boolean;
  onPhase?: (p: Phase) => void;
  /** Shown under the wheel before the spin. */
  idle?: React.ReactNode;
  /** Shown under the winner's name once the wheel has stopped. */
  after?: React.ReactNode;
};

/**
 * Drives the wheel from server time only: every viewer evaluates the same
 * function of (now − spunAt), so they all see the same frame. Late joiners
 * simply start mid-animation, or at the result once it's over.
 */
export function SpinStage({ entries, slices, palette, result, spunAt, serverOffset, reducedMotion, onPhase, idle, after }: Props) {
  const rotor = useRef<SVGGElement>(null);
  const [phase, setPhase] = useState<Phase>("waiting");
  const [current, setCurrent] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const onPhaseRef = useRef(onPhase);
  useEffect(() => {
    onPhaseRef.current = onPhase;
  });

  useEffect(() => {
    const report = (p: Phase) => {
      setPhase(p);
      onPhaseRef.current?.(p);
    };
    if (!result || !spunAt) {
      Promise.resolve().then(() => report("waiting"));
      return;
    }
    const n = slices.length;
    const start = spunAt + result.leadMs;
    const end = start + result.spinMs;
    const setAngle = (a: number) => {
      if (rotor.current) rotor.current.style.transform = `rotate(${a}deg)`;
    };
    const finish = () => {
      setAngle(result.rotation);
      setCurrent(result.sliceIndex);
      report("done");
    };

    let raf = 0;
    let lastSlice = -1;
    let lastPhase: Phase | null = null;
    const tick = () => {
      const now = Date.now() + serverOffset;
      if (reducedMotion || now >= end) return finish();
      let p: Phase;
      if (now < start) {
        p = "countdown";
        setAngle(0);
        setCountdown(Math.ceil((start - now) / 1000));
      } else {
        p = "spinning";
        const a = angleAt(now - start, result);
        setAngle(a);
        const idx = sliceUnderPointer(a, n);
        if (idx !== lastSlice) setCurrent((lastSlice = idx));
      }
      if (p !== lastPhase) report((lastPhase = p));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result, spunAt, serverOffset, reducedMotion, slices.length]);

  const entryIdx = current !== null ? slices[current] : undefined;
  const entry = entryIdx !== undefined ? entries[entryIdx] : undefined;

  return (
    <>
      <Wheel
        entries={entries}
        slices={slices}
        palette={palette}
        rotorRef={rotor}
        highlight={phase === "done" ? result?.entryIndex : undefined}
      />
      <div className="readout" aria-live="polite">
        {phase === "waiting" && idle}
        {phase === "countdown" && (
          <>
            <span className="label">Spinning in</span>
            <span className="readout-count num">{countdown}</span>
          </>
        )}
        {phase === "spinning" && entry && entryIdx !== undefined && (
          <span className="readout-name">
            <Avatar entry={entry} color={entryColor(entries, entryIdx, palette)} size={34} />
            {entry.name}
          </span>
        )}
        {phase === "done" && entry && entryIdx !== undefined && (
          <div className="winner">
            {entry.image && <Avatar entry={entry} color={entryColor(entries, entryIdx, palette)} size={72} />}
            <span className="label">Winner</span>
            <div className="winner-name">{entry.name}</div>
            {after}
          </div>
        )}
      </div>
    </>
  );
}

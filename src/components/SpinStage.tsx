"use client";
import { useEffect, useRef, useState } from "react";
import { angleAt, entryColor, sliceUnderPointer, type Entry, type PaletteName, type SpinResult } from "@/lib/draw";
import { Wheel, flick } from "./Wheel";
import { fanfare, tick as tickSound } from "@/lib/sound";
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
  /** Called once when the wheel comes to rest after being watched spinning (not on page load of a finished draw). */
  onLanded?: () => void;
};

/**
 * Drives the wheel from server time only: every viewer evaluates the same
 * function of (now − spunAt), so they all see the same frame. Late joiners
 * simply start mid-animation, or at the result once it's over.
 */
export function SpinStage({ entries, slices, palette, result, spunAt, serverOffset, reducedMotion, onPhase, idle, after, onLanded }: Props) {
  const rotor = useRef<HTMLDivElement>(null);
  const pointer = useRef<HTMLDivElement>(null);
  const onLandedRef = useRef(onLanded);
  const [phase, setPhase] = useState<Phase>("waiting");
  const [current, setCurrent] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const onPhaseRef = useRef(onPhase);
  useEffect(() => {
    onPhaseRef.current = onPhase;
    onLandedRef.current = onLanded;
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
    let watched = false;
    const tick = () => {
      const now = Date.now() + serverOffset;
      if (reducedMotion || now >= end) {
        finish();
        if (watched) {
          fanfare();
          onLandedRef.current?.();
        }
        return;
      }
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
        if (idx !== lastSlice) {
          if (lastSlice !== -1) {
            // A slice edge just passed the pointer.
            const speed = 1 - (now - start) / result.spinMs;
            flick(pointer.current, 0.45 + 0.55 * Math.min(1, speed * 1.4));
            tickSound();
          }
          setCurrent((lastSlice = idx));
        }
        watched = true;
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
        pointerRef={pointer}
        highlight={phase === "done" ? result?.entryIndex : undefined}
        winner={
          phase === "done" && result && entries[result.entryIndex]
            ? { name: result.name, image: entries[result.entryIndex].image, color: entryColor(entries, result.entryIndex, palette) }
            : null
        }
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

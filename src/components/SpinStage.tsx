"use client";
import { useEffect, useRef, useState } from "react";
import { angleAt, entryColor, sliceUnderPointer, type Entry, type SpinResult } from "@/lib/draw";
import { Wheel } from "./Wheel";

export type Phase = "waiting" | "countdown" | "spinning" | "done";

type Props = {
  entries: Entry[];
  slices: number[];
  result?: SpinResult;
  /** Server time (ms) the spin was committed. */
  spunAt?: number | null;
  /** Date.now() + offset = server time. */
  serverOffset: number;
  reducedMotion: boolean;
  onPhase?: (p: Phase) => void;
  idleLabel?: string;
};

/**
 * Drives the wheel from server time only: every viewer evaluates the same
 * function of (now − spunAt), so they all see the same frame. Late joiners
 * simply start mid-animation, or at the result once it's over.
 */
export function SpinStage({ entries, slices, result, spunAt, serverOffset, reducedMotion, onPhase, idleLabel }: Props) {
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
      report("waiting");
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
    if (reducedMotion || Date.now() + serverOffset >= end) {
      finish();
      return;
    }

    let raf = 0;
    let lastSlice = -1;
    let lastPhase: Phase | null = null;
    const tick = () => {
      const now = Date.now() + serverOffset;
      if (now >= end) return finish();
      let p: Phase;
      if (now < start) {
        p = "countdown";
        setAngle(0);
        setCountdown(Math.ceil((start - now) / 1000));
        if (lastSlice !== sliceUnderPointer(0, n)) setCurrent((lastSlice = sliceUnderPointer(0, n)));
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
  const name = entryIdx !== undefined ? entries[entryIdx]?.name : undefined;

  let label = idleLabel ?? "Ready";
  let sub: string | undefined;
  if (phase === "countdown") {
    label = String(countdown);
    sub = "Spinning…";
  } else if (phase === "spinning") {
    label = name ?? "";
  } else if (phase === "done" && result) {
    label = result.name;
    sub = "Winner";
  }

  return (
    <Wheel
      entries={entries}
      slices={slices}
      rotorRef={rotor}
      label={label}
      sublabel={sub}
      labelColor={phase === "spinning" || phase === "done" ? entryColor(entries, entryIdx ?? 0) : undefined}
      highlight={phase === "done" ? result?.entryIndex : undefined}
      labelImage={phase === "spinning" || phase === "done" ? entries[entryIdx ?? -1]?.image : undefined}
    />
  );
}

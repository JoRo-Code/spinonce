"use client";
import { useEffect, useRef, useState } from "react";
import { buildSlices, easeSpin, entryColor, rotationFor, sliceUnderPointer } from "@/lib/draw";
import { usePrefersReducedMotion } from "@/lib/ui-hooks";
import { Wheel } from "./Wheel";
import { Avatar } from "./bits";

const ENTRIES = [
  { name: "Oscar", weight: 3 },
  { name: "Jonas", weight: 4 },
  { name: "Sophie", weight: 3 },
  { name: "Maja", weight: 2 },
  { name: "Elias", weight: 3 },
];
const SLICES = buildSlices(ENTRIES);
const SPIN = 5200;
const PAUSE = 2600;

/** Decorative only: spins on a loop in the browser. Real draws are decided on the server. */
export function DemoWheel() {
  const rotor = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let base = 0;
    let target = 0;
    let t0 = 0;
    let timer: ReturnType<typeof setTimeout>;
    const n = SLICES.length;
    const go = () => {
      setDone(false);
      const idx = Math.floor(Math.random() * n);
      target = base - (base % 360) + rotationFor(idx, n, 0.2 + Math.random() * 0.6, 4);
      t0 = performance.now();
      const from = base;
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / SPIN);
        const a = from + (target - from) * easeSpin(p);
        if (rotor.current) rotor.current.style.transform = `rotate(${a}deg)`;
        setCurrent(sliceUnderPointer(a, n));
        if (p < 1) raf = requestAnimationFrame(tick);
        else {
          base = target;
          setDone(true);
          timer = setTimeout(go, PAUSE);
        }
      };
      raf = requestAnimationFrame(tick);
    };
    timer = setTimeout(go, 900);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [reduced]);

  const i = current === null ? null : SLICES[current];
  return (
    <>
      <p className="sr-only">
        Example wheel with five people: {ENTRIES.map((e) => `${e.name} (${e.weight} tickets)`).join(", ")}.
      </p>
      <div aria-hidden>
        <Wheel entries={ENTRIES} slices={SLICES} rotorRef={rotor} highlight={done && i !== null ? i : undefined} />
        <div className="readout">
          <span className="label">{done ? "Winner" : "\u00a0"}</span>
          <span className="readout-name">
            {i !== null ? (
              <>
                <Avatar entry={ENTRIES[i]} color={entryColor(ENTRIES, i)} size={30} />
                {ENTRIES[i].name}
              </>
            ) : (
              "\u00a0"
            )}
          </span>
        </div>
      </div>
    </>
  );
}

"use client";
import { memo, useMemo, type Ref } from "react";
import { entryColor, type Entry, type PaletteName } from "@/lib/draw";

const R = 100;

function point(deg: number, r = R) {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`;
}

const Slices = memo(function Slices({ slices, colors, highlight }: { slices: number[]; colors: string[]; highlight?: number }) {
  const n = slices.length;
  if (n === 0) return <circle r={R} fill="#f1f1f1" />;
  if (n === 1) return <circle r={R} fill={colors[slices[0]]} />;
  const s = 360 / n;
  const sep = n > 160 ? 0 : n > 60 ? 0.35 : 0.8;
  return (
    <>
      {slices.map((entry, i) => (
        <path
          key={i}
          d={`M0 0 L${point(i * s)} A${R} ${R} 0 0 1 ${point((i + 1) * s)} Z`}
          fill={colors[entry]}
          opacity={highlight === undefined || highlight === entry ? 1 : 0.18}
          stroke="#fff"
          strokeWidth={sep}
          strokeLinejoin="round"
        />
      ))}
    </>
  );
});

type Props = {
  entries: Entry[];
  slices: number[];
  palette?: PaletteName;
  /** Ref to the rotating group, so the animation loop can set its transform without re-rendering. */
  rotorRef?: Ref<SVGGElement>;
  angle?: number;
  /** Fade every slice that doesn't belong to this entry (used after the result). */
  highlight?: number;
};

export function Wheel({ entries, slices, palette, rotorRef, angle = 0, highlight }: Props) {
  const colors = useMemo(() => entries.map((_, i) => entryColor(entries, i, palette)), [entries, palette]);
  return (
    <div className="wheel">
      <svg viewBox="-102 -102 204 204" role="img" aria-label="Prize wheel">
        <g ref={rotorRef} style={{ transform: `rotate(${angle}deg)` }}>
          <Slices slices={slices} colors={colors} highlight={highlight} />
        </g>
        <circle r={R} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={0.6} />
        <circle r={9} fill="#fff" />
        <circle r={9} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={0.6} />
      </svg>
      <div className="wheel-pointer" aria-hidden />
    </div>
  );
}

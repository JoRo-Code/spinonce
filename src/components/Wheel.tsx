"use client";
import { memo, useMemo, type Ref } from "react";
import { entryColor, type Entry } from "@/lib/draw";

const R = 100;

function point(deg: number, r = R) {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`;
}

const Slices = memo(function Slices({ slices, colors, highlight }: { slices: number[]; colors: string[]; highlight?: number }) {
  const n = slices.length;
  if (n === 0) return <circle r={R} fill="rgba(230,245,200,0.08)" />;
  if (n === 1) return <circle r={R} fill={colors[slices[0]]} />;
  const s = 360 / n;
  const thin = n > 120;
  return (
    <>
      {slices.map((entry, i) => (
        <path
          key={i}
          d={`M0 0 L${point(i * s)} A${R} ${R} 0 0 1 ${point((i + 1) * s)} Z`}
          fill={colors[entry]}
          opacity={highlight === undefined || highlight === entry ? 1 : 0.35}
          style={{ stroke: "var(--bg)" }}
          strokeOpacity={thin ? 0.25 : 0.45}
          strokeWidth={thin ? 0.15 : 0.4}
        />
      ))}
    </>
  );
});

type Props = {
  entries: Entry[];
  slices: number[];
  /** Ref to the rotating group, so the animation loop can set its transform without re-rendering. */
  rotorRef?: Ref<SVGGElement>;
  angle?: number;
  label?: string;
  sublabel?: string;
  /** Dim every slice that doesn't belong to this entry (used after the result). */
  highlight?: number;
  labelColor?: string;
  labelImage?: string | null;
};

export function Wheel({ entries, slices, rotorRef, angle = 0, label, sublabel, highlight, labelColor, labelImage }: Props) {
  const colors = useMemo(() => entries.map((_, i) => entryColor(entries, i)), [entries]);
  return (
    <div className="wheel">
      <svg viewBox="-112 -112 224 224" role="img" aria-label="Prize wheel">
        <defs>
          <radialGradient id="wheel-shade" r="0.5">
            <stop offset="0.55" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.18" />
          </radialGradient>
        </defs>
        <circle r={R + 8} style={{ fill: "var(--bg-deep)" }} />
        <g ref={rotorRef} style={{ transform: `rotate(${angle}deg)` }}>
          <Slices slices={slices} colors={colors} highlight={highlight} />
        </g>
        <circle r={R} fill="url(#wheel-shade)" pointerEvents="none" />
        <circle r={R + 2} fill="none" stroke="#fff" strokeWidth={5} />
        <circle r={31} style={{ fill: "var(--bg)" }} stroke="#fff" strokeWidth={2.5} />
      </svg>
      <div className="wheel-pointer" aria-hidden />
      <div className="wheel-label" aria-live="off">
        {labelImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="wheel-label-img" src={labelImage} alt="" />
        )}
        <span className="wheel-label-name" style={labelColor ? { color: labelColor } : undefined}>
          {label}
        </span>
        {sublabel && <span className="wheel-label-sub">{sublabel}</span>}
      </div>
    </div>
  );
}

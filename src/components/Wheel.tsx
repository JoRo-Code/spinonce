"use client";
import { memo, useId, useMemo, type Ref } from "react";
import { entryColor, inkOn, type Entry, type PaletteName } from "@/lib/draw";

const R = 100;
const LABEL_OUTER = 91;
const LABEL_INNER = 17;

function point(deg: number, r = R) {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`;
}

/** Font size (viewBox units) that fits a slice, or 0 when slices are too thin for text. */
function labelSize(n: number) {
  const arc = (2 * Math.PI * 62) / n; // slice width around the middle of the label
  const fs = Math.min(9, arc * 0.62);
  return fs < 3.2 ? 0 : fs;
}

/** Diameter (viewBox units) of an outcome picture near the rim, or 0 when slices are too thin. */
function imageSize(n: number) {
  const arc = (2 * Math.PI * 78) / n;
  const d = Math.min(24, arc * 0.78);
  return d < 7 ? 0 : d;
}

function fit(name: string, fs: number, outer = LABEL_OUTER) {
  const max = Math.max(3, Math.floor((outer - LABEL_INNER) / (fs * 0.55)));
  return name.length > max ? name.slice(0, max - 1).trimEnd() + "…" : name;
}

const Slices = memo(function Slices({
  slices, colors, names, images, highlight, uid,
}: { slices: number[]; colors: string[]; names: string[]; images: (string | null | undefined)[]; highlight?: number; uid: string }) {
  const n = slices.length;
  if (n === 0) return <circle r={R} fill="#f1f1f1" />;
  const s = 360 / n;
  const sep = n > 160 ? 0 : n > 60 ? 0.35 : 0.8;
  const fs = labelSize(n);
  const img = images.some(Boolean) ? imageSize(n) : 0;
  const rImg = R - 4 - img / 2;
  const dim = (entry: number) => (highlight === undefined || highlight === entry ? 1 : 0.18);
  return (
    <>
      {img > 0 && (
        <defs>
          {images.map((src, e) =>
            src ? (
              <pattern key={e} id={`${uid}-img-${e}`} patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href={src} width="1" height="1" preserveAspectRatio="xMidYMid slice" />
              </pattern>
            ) : null,
          )}
        </defs>
      )}
      {n === 1 ? (
        <circle r={R} fill={colors[slices[0]]} />
      ) : (
        slices.map((entry, i) => (
          <path
            key={i}
            d={`M0 0 L${point(i * s)} A${R} ${R} 0 0 1 ${point((i + 1) * s)} Z`}
            fill={colors[entry]}
            opacity={dim(entry)}
            stroke="#fff"
            strokeWidth={sep}
            strokeLinejoin="round"
          />
        ))
      )}
      {img > 0 &&
        slices.map((entry, i) =>
          images[entry] ? (
            <g
              key={`i${i}`}
              // Picture sits near the rim, upright relative to the rim.
              transform={`rotate(${(i + 0.5) * s - 90}) translate(${rImg} 0) rotate(90)`}
              opacity={dim(entry)}
            >
              <circle r={img / 2} fill={`url(#${uid}-img-${entry})`} stroke="#fff" strokeWidth={Math.max(0.5, img * 0.06)} />
            </g>
          ) : null,
        )}
      {fs > 0 &&
        // Labels are drawn for the eye; screen readers get the entries table instead.
        slices.map((entry, i) => (
          <text
            key={`t${i}`}
            // Along the slice's centre line, reading from the hub out to the rim.
            transform={`rotate(${(i + 0.5) * s - 90})`}
            x={img > 0 && images[entry] ? rImg - img / 2 - 2.5 : LABEL_OUTER}
            y={0}
            textAnchor="end"
            dominantBaseline="central"
            fontSize={fs}
            fontWeight={500}
            fill={inkOn(colors[entry])}
            aria-hidden
            opacity={dim(entry)}
            style={{ fontFamily: "var(--body)", letterSpacing: "-0.01em" }}
          >
            {fit(names[entry] ?? "", fs, img > 0 && images[entry] ? rImg - img / 2 - 2.5 : LABEL_OUTER)}
          </text>
        ))}
    </>
  );
});

type Props = {
  entries: Entry[];
  slices: number[];
  palette?: PaletteName;
  /**
   * Ref to the rotating layer, so the animation loop can set its transform without
   * re-rendering. It's an HTML element (not an SVG group) so the browser rotates an
   * already-painted GPU layer instead of redrawing every slice, label and picture each frame.
   */
  rotorRef?: Ref<HTMLDivElement>;
  /** Ref to the pointer, so it can flick when a slice edge passes. */
  pointerRef?: Ref<HTMLDivElement>;
  angle?: number;
  /** Fade every slice that doesn't belong to this entry (used after the result). */
  highlight?: number;
  labels?: boolean;
  /** Shown big in the middle of the wheel once it has landed. */
  winner?: { name: string; image?: string | null; color: string } | null;
};

export function Wheel({ entries, slices, palette, rotorRef, pointerRef, angle = 0, highlight, labels = true, winner }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const images = useMemo(() => entries.map((e) => e.image), [entries]);
  const colors = useMemo(() => entries.map((_, i) => entryColor(entries, i, palette)), [entries, palette]);
  const names = useMemo(() => (labels ? entries.map((e) => e.name) : []), [entries, labels]);
  return (
    <div className="wheel">
      <div className="wheel-rotor" ref={rotorRef} style={{ transform: `rotate(${angle}deg)` }}>
        <svg viewBox="-102 -102 204 204" role="img" aria-label="Prize wheel">
          <Slices slices={slices} colors={colors} names={names} images={images} highlight={highlight} uid={uid} />
        </svg>
      </div>
      <svg className="wheel-overlay" viewBox="-102 -102 204 204" aria-hidden>
        <circle r={R} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={0.6} />
        <circle r={9} fill="#fff" />
        <circle r={9} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={0.6} />
      </svg>
      <div className="wheel-pointer" ref={pointerRef} aria-hidden />
      {winner && (
        <div className="wheel-winner" aria-hidden style={{ background: winner.color, color: inkOn(winner.color) }}>
          {winner.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={winner.image} alt="" />
          ) : (
            <span>{winner.name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Kick the pointer sideways as a slice edge passes it. Uses the Web Animations API,
 * which runs on the compositor and never forces a layout mid-frame.
 */
export function flick(el: HTMLElement | null, strength = 1) {
  if (!el?.animate) return;
  el.animate(
    [
      { transform: `translateX(-50%) rotate(${-22 * strength}deg)` },
      { transform: "translateX(-50%) rotate(0deg)" },
    ],
    { duration: 180, easing: "cubic-bezier(0.3, 1.6, 0.5, 1)" },
  );
}

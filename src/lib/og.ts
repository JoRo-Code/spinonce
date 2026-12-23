import "server-only";
import { entryColor, type Entry, type PaletteName } from "./draw";

/** Inter Tight for share images. Without a browser user agent Google Fonts serves TrueType, which the renderer can read. */
export async function ogFonts(text: string) {
  const load = async (weight: number) => {
    try {
      const css = await (
        await fetch(`https://fonts.googleapis.com/css2?family=Inter+Tight:wght@${weight}&text=${encodeURIComponent(text)}`)
      ).text();
      const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
      return url ? await (await fetch(url)).arrayBuffer() : null;
    } catch {
      return null;
    }
  };
  const [semi, medium] = await Promise.all([load(600), load(500)]);
  const fonts = [
    ...(semi ? [{ name: "Inter Tight", data: semi, weight: 600 as const }] : []),
    ...(medium ? [{ name: "Inter Tight", data: medium, weight: 500 as const }] : []),
  ];
  return fonts.length ? fonts : undefined;
}

/** The wheel as an SVG data URL, for <img> inside an ImageResponse. */
export function wheelDataUrl(slices: number[], entries: Entry[], palette: PaletteName, rotate = -12) {
  const n = slices.length;
  const R = 100;
  const p = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(R * Math.sin(a)).toFixed(2)} ${(-R * Math.cos(a)).toFixed(2)}`;
  };
  const sep = n > 160 ? 0 : n > 60 ? 0.35 : 0.8;
  const paths = slices
    .map((e, i) => `<path d="M0 0 L${p((i * 360) / n)} A${R} ${R} 0 0 1 ${p(((i + 1) * 360) / n)} Z" fill="${entryColor(entries, e, palette)}" stroke="#fff" stroke-width="${sep}"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-102 -102 204 204"><g transform="rotate(${rotate})">${paths}</g><circle r="9" fill="#fff"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** The SpinOnce mark (wheel with one slice taken out), as an SVG data URL. */
export function markDataUrl(color = "#151515") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-11 -11 22 22"><path d="M0 0 L0 -10 A10 10 0 1 1 -7.07 -7.07 Z" fill="${color}"/><path d="M0 0 L-7.07 -7.07 A10 10 0 0 1 0 -10 Z" fill="${color}" opacity="0.25"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Pointer triangle (CSS border triangles don't render in share images). */
export function pointerDataUrl(color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 26"><path d="M0 0 H22 L11 26 Z" fill="${color}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

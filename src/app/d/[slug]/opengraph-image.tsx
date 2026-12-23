import { ImageResponse } from "next/og";
import { getDrawAdmin } from "@/lib/admin";
import { buildSlices, entryColor, resolveTheme, type Entry } from "@/lib/draw";

export const alt = "Live draw on SpinOnce";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function font(weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    // Without a browser user agent Google Fonts serves TrueType, which the image renderer can read.
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=Inter+Tight:wght@${weight}&text=${encodeURIComponent(text)}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

function wheelSvg(slices: number[], entries: Entry[], bg: string) {
  const n = slices.length;
  const R = 100;
  const p = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(R * Math.sin(a)).toFixed(2)} ${(-R * Math.cos(a)).toFixed(2)}`;
  };
  const paths = slices
    .map((e, i) => `<path d="M0 0 L${p((i * 360) / n)} A${R} ${R} 0 0 1 ${p(((i + 1) * 360) / n)} Z" fill="${entryColor(entries, e)}" stroke="${bg}" stroke-width="0.4"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-108 -108 216 216"><g transform="rotate(-12)">${paths}</g><circle r="102" fill="none" stroke="#fff" stroke-width="5"/><circle r="30" fill="${bg}" stroke="#fff" stroke-width="2.5"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const draw = await getDrawAdmin(slug);
  const isPublic = draw && draw.status !== "draft";
  const title = isPublic ? draw.title || "Untitled draw" : "Live draw";
  const status = !isPublic ? "Coming soon" : draw.status === "spun" ? "Winner drawn" : "Locked · spinning soon";
  const demo = [3, 4, 3, 2, 3].map((weight, i) => ({ name: `${i}`, weight }));
  const entries = isPublic && draw.slices?.length ? draw.entries : demo;
  const slices = isPublic && draw.slices?.length ? draw.slices : buildSlices(demo);
  const t = resolveTheme(isPublic ? draw.theme : null);
  const text = `${title}Live drawSpinOnce${status}·${draw?.entries.length ?? 0} entries0123456789`;
  const [bold, semi] = await Promise.all([font(800, text), font(600, text)]);
  const fonts = [
    ...(bold ? [{ name: "Inter Tight", data: bold, weight: 800 as const }] : []),
    ...(semi ? [{ name: "Inter Tight", data: semi, weight: 600 as const }] : []),
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: t.bg, fontFamily: "Inter Tight", color: "#fff", position: "relative" }}>
        <div style={{ position: "absolute", left: 600, top: 0, bottom: 0, width: 4, background: "rgba(255,255,255,0.35)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 64px 72px", width: 700 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600, color: "#e6f5c8" }}>
            <div style={{ width: 18, height: 18, borderRadius: 9, background: "#ff6f59" }} />
            SpinOnce
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: t.accent, color: "#fff", padding: "10px 22px", borderRadius: 999, fontSize: 28, fontWeight: 800, letterSpacing: 1 }}>
                <div style={{ width: 14, height: 14, borderRadius: 7, background: "#fff" }} />
                LIVE DRAW
              </div>
            </div>
            <div style={{ fontSize: title.length > 40 ? 58 : 72, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5 }}>{title}</div>
          </div>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: "#e6f5c8" }}>
            {status}
            {isPublic ? ` · ${draw.entries.length} entries` : ""}
          </div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: -90, top: 55, width: 560, height: 560 }}>
          <img src={wheelSvg(slices, entries, t.bg)} width={560} height={560} alt="" />
        </div>
        <div style={{ position: "absolute", right: 172, top: 30, width: 0, height: 0, borderLeft: "18px solid transparent", borderRight: "18px solid transparent", borderTop: `40px solid ${t.accent}` }} />
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}

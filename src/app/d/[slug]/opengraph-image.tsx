import { ImageResponse } from "next/og";
import { getDrawAdmin } from "@/lib/admin";
import { buildSlices, entryColor, resolveTheme, type Entry, type PaletteName } from "@/lib/draw";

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

function wheelSvg(slices: number[], entries: Entry[], palette: PaletteName) {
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-102 -102 204 204"><g transform="rotate(-12)">${paths}</g><circle r="9" fill="#fff"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const draw = await getDrawAdmin(slug);
  const isPublic = draw && draw.status !== "draft";
  const title = isPublic ? draw.title || "Untitled draw" : "Live draw";
  const status = !isPublic ? "Coming soon" : draw.status === "spun" ? "Winner drawn" : "Spinning soon";
  const demo = [3, 4, 3, 2, 3].map((weight, i) => ({ name: `${i}`, weight }));
  const entries = isPublic && draw.slices?.length ? draw.entries : demo;
  const slices = isPublic && draw.slices?.length ? draw.slices : buildSlices(demo);
  const t = resolveTheme(isPublic ? draw.theme : null);
  const meta = isPublic ? `${status} · ${draw.entries.length} outcomes` : status;
  const text = `${title}Live drawSpinOnce${meta}spinonce.app0123456789`;
  const [semi, medium] = await Promise.all([font(600, text), font(500, text)]);
  const fonts = [
    ...(semi ? [{ name: "Inter Tight", data: semi, weight: 600 as const }] : []),
    ...(medium ? [{ name: "Inter Tight", data: medium, weight: 500 as const }] : []),
  ];
  const live = isPublic && draw.status === "locked";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", fontFamily: "Inter Tight", color: "#151515", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 60px 72px", width: 660 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 600, letterSpacing: -1 }}>
            {t.logo ? (
              <img src={t.logo} height={44} style={{ objectFit: "contain" }} alt="" />
            ) : (
              "SpinOnce"
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#f5f5f5", padding: "10px 20px", borderRadius: 999, fontSize: 26, fontWeight: 500 }}>
                <div style={{ width: 12, height: 12, borderRadius: 6, background: live ? "#e5484d" : "#1f9d6b" }} />
                Live draw
              </div>
            </div>
            <div style={{ fontSize: title.length > 36 ? 60 : 76, fontWeight: 500, lineHeight: 1.02, letterSpacing: -3.4 }}>{title}</div>
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: "#707070" }}>{meta}</div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: -70, top: 65, width: 540, height: 540 }}>
          <img src={wheelSvg(slices, entries, t.palette)} width={540} height={540} alt="" />
        </div>
        <div style={{ position: "absolute", right: 183, top: 44, width: 0, height: 0, borderLeft: "17px solid transparent", borderRight: "17px solid transparent", borderTop: `32px solid ${t.accent}` }} />
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}

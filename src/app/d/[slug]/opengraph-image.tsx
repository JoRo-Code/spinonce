import { ImageResponse } from "next/og";
import { getDrawAdmin } from "@/lib/admin";
import { buildSlices, resolveTheme } from "@/lib/draw";
import { markDataUrl, ogFonts, pointerDataUrl, wheelDataUrl } from "@/lib/og";

export const alt = "Live draw on SpinOnce";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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
  const text = `${title}Live drawWinner drawnSpinOnce${meta}spinonce.app0123456789`;
  const fonts = await ogFonts(text);
  const live = isPublic && draw.status === "locked";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", fontFamily: "Inter Tight", color: "#151515", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 60px 72px", width: 660 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 600, letterSpacing: -1 }}>
            {t.logo ? (
              <img src={t.logo} height={44} style={{ objectFit: "contain" }} alt="" />
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img src={markDataUrl()} width={32} height={32} alt="" />
                SpinOnce
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#f5f5f5", padding: "10px 20px", borderRadius: 999, fontSize: 26, fontWeight: 500 }}>
                <div style={{ width: 12, height: 12, borderRadius: 6, background: live ? "#e5484d" : "#1f9d6b" }} />
                {isPublic && draw.status === "spun" ? "Winner drawn" : "Live draw"}
              </div>
            </div>
            <div style={{ fontSize: title.length > 36 ? 60 : 76, fontWeight: 500, lineHeight: 1.02, letterSpacing: -3.4 }}>{title}</div>
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: "#707070" }}>{meta}</div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: -70, top: 65, width: 540, height: 540 }}>
          <img src={wheelDataUrl(slices, entries, t.palette)} width={540} height={540} alt="" />
        </div>
        <img src={pointerDataUrl(t.accent)} width={34} height={40} alt="" style={{ position: "absolute", right: 183, top: 44 }} />
      </div>
    ),
    { ...size, fonts },
  );
}

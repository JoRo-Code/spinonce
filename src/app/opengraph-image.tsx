import { ImageResponse } from "next/og";
import { buildSlices } from "@/lib/draw";
import { markDataUrl, ogFonts, pointerDataUrl, wheelDataUrl } from "@/lib/og";

export const alt = "SpinOnce — live, verifiable prize draws";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const DEMO = [3, 4, 3, 2, 3, 2].map((weight, i) => ({ name: `${i}`, weight }));

export default async function Image() {
  const fonts = await ogFonts("SpinOnceSpin once.Everyone watches.Live prize drawsspinonce.app");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", fontFamily: "Inter Tight", color: "#151515", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 60px 72px", width: 680 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 32, fontWeight: 600, letterSpacing: -1 }}>
            <img src={markDataUrl()} width={34} height={34} alt="" />
            SpinOnce
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#f5f5f5", padding: "10px 20px", borderRadius: 999, fontSize: 26, fontWeight: 500 }}>
                <div style={{ width: 12, height: 12, borderRadius: 6, background: "#e5484d" }} />
                Live prize draws
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 72, fontWeight: 500, lineHeight: 1.02, letterSpacing: -3.2 }}>
              <span>Spin once.</span>
              <span>Everyone watches.</span>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: "#707070" }}>spinonce.app</div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: -70, top: 65, width: 540, height: 540 }}>
          <img src={wheelDataUrl(buildSlices(DEMO), DEMO, "soft", -20)} width={540} height={540} alt="" />
        </div>
        <img src={pointerDataUrl("#151515")} width={34} height={40} alt="" style={{ position: "absolute", right: 183, top: 44 }} />
      </div>
    ),
    { ...size, fonts },
  );
}

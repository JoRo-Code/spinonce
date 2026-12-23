/* eslint-disable @next/next/no-img-element -- share images are rendered by next/og, which needs plain <img>. */
import "server-only";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { buildSlices, entryColor, inkOn, resolveTheme, type Draw } from "@/lib/draw";
import { markDataUrl, ogFonts, pointerDataUrl, wheelDataUrl } from "@/lib/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** "Wed 24 Dec, 20:00 CET" in the host's time zone (or UTC if we don't know it). */
export function spinTimeLabel(ms: number, timeZone?: string | null) {
  const tz = timeZone || "UTC";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz, timeZoneName: "short",
    }).format(ms).replace(/ at /, ", ");
  } catch {
    return new Date(ms).toUTCString();
  }
}

/**
 * Share images can't decode WebP, which is what browsers give us for pictures.
 * Re-encode as PNG/JPEG (and fetch remote covers) before drawing. Falls back to null.
 */
async function drawable(src: string | null | undefined, box?: { width: number; height: number }): Promise<string | null> {
  if (!src) return null;
  try {
    let buf: Buffer;
    if (src.startsWith("data:")) {
      buf = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
    } else {
      const res = await fetch(src, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    }
    if (!box) {
      const out = await sharp(buf).rotate().png().toBuffer();
      return `data:image/png;base64,${out.toString("base64")}`;
    }
    const upright = await sharp(buf).rotate().toBuffer();
    const { width = 1, height = 1 } = await sharp(upright).metadata();
    let out: Buffer;
    if (width / height <= (box.width / box.height) * 1.5) {
      // Portrait or square: fill the panel, keeping the most interesting part.
      out = await sharp(upright).resize(box.width, box.height, { fit: "cover", position: "attention" }).jpeg({ quality: 84 }).toBuffer();
    } else {
      // Wide pictures (banners, often with text): show all of it, over a blurred fill of itself.
      const bg = await sharp(upright).resize(box.width, box.height, { fit: "cover" }).blur(70).modulate({ brightness: 0.62, saturation: 1.1 }).toBuffer();
      const fg = await sharp(upright).resize(box.width, box.height, { fit: "inside" }).toBuffer();
      out = await sharp(bg).composite([{ input: fg, gravity: "center" }]).jpeg({ quality: 84 }).toBuffer();
    }
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

function people(draw: Draw, room: number) {
  const names = [...draw.entries].sort((a, b) => b.weight - a.weight).map((e) => e.name);
  let take = Math.min(3, names.length);
  while (take > 1 && names.slice(0, take).join(", ").length > room) take--;
  const shown = names.slice(0, take).join(", ");
  const more = names.length - take;
  const tickets = draw.entries.reduce((a, e) => a + e.weight, 0);
  return `${more > 0 ? `${shown} +${more}` : shown} · ${tickets} ${tickets === 1 ? "ticket" : "tickets"}`;
}

/**
 * The share card for a draw (what LinkedIn, Slack and iMessage show).
 * `asLocked` renders a draft as it will look once locked, for the editor's preview.
 */
export async function drawCard(draw: Draw | null, { asLocked = false } = {}) {
  const visible = draw && (draw.status !== "draft" || asLocked);
  const t = resolveTheme(visible ? draw.theme : null);
  const title = visible ? draw.title || "Untitled draw" : "Live draw";
  const spun = visible && draw.status === "spun" && draw.result;
  const winner = spun ? draw.entries[draw.result!.entryIndex] : null;
  const winnerColor = spun ? entryColor(draw.entries, draw.result!.entryIndex, t.palette) : "#151515";
  const pill = spun ? "Winner drawn" : "Live draw";
  const when = !visible
    ? "Coming soon"
    : spun
      ? ""
      : draw.scheduledAt
        ? `Spins ${spinTimeLabel(draw.scheduledAt, draw.timeZone)}`
        : "Watch it spin live";
  // Characters of names that fit next to the avatars without running into the picture.
  const who = visible && draw.entries.length ? people(draw, draw.cover ? 18 : 24) : "spinonce.app";
  const cover = visible ? await drawable(draw.cover, { width: 1000, height: 1260 }) : null;

  const demo = [3, 4, 3, 2, 3].map((weight, i) => ({ name: `${i}`, weight }));
  const entries = visible && draw.entries.length ? draw.entries : demo;
  const slices = visible && draw.entries.length ? (draw.slices?.length ? draw.slices : buildSlices(draw.entries)) : buildSlices(demo);
  const avatars = visible
    ? await Promise.all(draw.entries.slice(0, 5).map(async (e, i) => ({ ...e, i, image: await drawable(e.image) })))
    : [];
  const winnerImage = winner ? await drawable(winner.image) : null;

  const fonts = await ogFonts(`${title}${pill}${when}${who}+Winner${winner?.name ?? ""}SpinOnce spinonce.app0123456789…,·`);
  const titleSize = title.length > 44 ? 54 : title.length > 26 ? 66 : 78;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", fontFamily: "Inter Tight", color: "#151515", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 44px 56px 72px", width: 700, flexShrink: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 600, letterSpacing: -1 }}>
            {t.logo ? (
              <img src={t.logo} height={46} style={{ objectFit: "contain" }} alt="" />
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img src={markDataUrl()} width={32} height={32} alt="" />
                SpinOnce
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#f3f3f3", padding: "9px 20px", borderRadius: 999, fontSize: 25, fontWeight: 500 }}>
                <div style={{ width: 12, height: 12, borderRadius: 6, background: spun ? "#1f9d6b" : "#e5484d" }} />
                {pill}
              </div>
            </div>
            <div style={{ fontSize: titleSize, fontWeight: 500, lineHeight: 1.02, letterSpacing: -titleSize * 0.045 }}>{title}</div>
            {winner ? (
              <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 6 }}>
                <Avatar name={winner.name} image={winnerImage} color={winnerColor} size={64} />
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ fontSize: 20, fontWeight: 500, color: "#707070", letterSpacing: 2 }}>WINNER</div>
                  <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1.6, lineHeight: 1.05 }}>{winner.name}</div>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", fontSize: 34, fontWeight: 500, letterSpacing: -0.8, color: "#151515" }}>{when}</div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {avatars.length > 0 && (
              <div style={{ display: "flex" }}>
                {avatars.map((e, i) => (
                  <div key={i} style={{ display: "flex", marginLeft: i ? -12 : 0, borderRadius: 999, border: "3px solid #fff" }}>
                    <Avatar name={e.name} image={e.image} color={entryColor(draw!.entries, e.i, t.palette)} size={40} />
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: "flex", fontSize: 25, fontWeight: 500, color: "#707070", whiteSpace: "nowrap", overflow: "hidden", maxWidth: 400 }}>{who}</div>
          </div>
        </div>

        {cover ? (
          <img src={cover} width={500} height={630} style={{ position: "absolute", right: 0, top: 0 }} alt="" />
        ) : (
          <div style={{ display: "flex", position: "absolute", right: 0, top: 0, width: 540, height: 630 }}>
            <img src={wheelDataUrl(slices, entries, t.palette)} width={540} height={540} alt="" style={{ position: "absolute", left: 70, top: 65 }} />
            <img src={pointerDataUrl(t.accent)} width={34} height={40} alt="" style={{ position: "absolute", left: 323, top: 44 }} />
          </div>
        )}
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}

function Avatar({ name, image, color, size }: { name: string; image?: string | null; color: string; size: number }) {
  if (image) return <img src={image} width={size} height={size} style={{ borderRadius: size, objectFit: "cover" }} alt="" />;
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, background: color, color: inkOn(color), alignItems: "center", justifyContent: "center", fontSize: size * 0.46, fontWeight: 600 }}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

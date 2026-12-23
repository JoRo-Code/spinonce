"use client";
import Link from "next/link";
import { useState } from "react";
import { chances, entryColor, type DrawStatus, type Entry } from "@/lib/draw";

export function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-dot" aria-hidden />
      SpinOnce
    </Link>
  );
}

export function StatusBadge({ status }: { status: DrawStatus }) {
  const label = status === "draft" ? "Draft" : status === "locked" ? "Locked" : "Done";
  return <span className={`badge badge-${status}`}>{label}</span>;
}

export function LivePill({ live, watching }: { live: boolean; watching: number | null }) {
  return (
    <div className="live-row">
      {live ? (
        <span className="live-pill">
          <span className="live-dot" aria-hidden />
          LIVE
        </span>
      ) : (
        <span className="live-pill live-pill-off">Finished</span>
      )}
      {watching !== null && (
        <span className="watching">
          {watching} watching now
        </span>
      )}
    </div>
  );
}

export function Legend({ entries, winner }: { entries: Entry[]; winner?: number }) {
  const pct = chances(entries);
  const total = entries.reduce((a, e) => a + (Number.isFinite(e.weight) ? e.weight : 0), 0);
  return (
    <div className="legend">
      <div className="legend-head">
        <span>Entry</span>
        <span>Weight</span>
        <span>Chance</span>
      </div>
      <ul>
        {entries.map((e, i) => (
          <li key={i} className={winner === i ? "legend-winner" : winner !== undefined ? "legend-dim" : ""}>
            <span className="legend-name">
              <Avatar entry={e} color={entryColor(entries, i)} />
              {e.name || <em>Unnamed</em>}
            </span>
            <span className="num">{e.weight}</span>
            <span className="num">{pct[i].toFixed(pct[i] < 10 ? 1 : 0)}%</span>
          </li>
        ))}
      </ul>
      <div className="legend-foot">
        {entries.length} entries · {total} slices
      </div>
    </div>
  );
}

export function CopyLink({ url }: { url?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn btn-ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(url ?? window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? "Link copied ✓" : "Copy link"}
    </button>
  );
}

const fmt = (ms: number) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(ms));

export function Time({ ms }: { ms: number | null | undefined }) {
  if (!ms) return <span className="muted">—</span>;
  return <time dateTime={new Date(ms).toISOString()}>{fmt(ms)}</time>;
}

export function Avatar({ entry, color, size = 28 }: { entry: Entry; color: string; size?: number }) {
  const style = { width: size, height: size, borderColor: color, background: color };
  return entry.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={entry.image} alt="" style={style} />
  ) : (
    <span className="avatar avatar-empty" style={style} aria-hidden />
  );
}

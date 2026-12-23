"use client";
import Link from "next/link";
import { useState } from "react";
import { useMounted } from "@/lib/ui-hooks";
import { chances, entryColor, type DrawStatus, type Entry, type PaletteName } from "@/lib/draw";

export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  // A wheel with one slice taken out: "once".
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <path d="M10 10 L10 1 A9 9 0 1 1 3.64 3.64 Z" fill="currentColor" />
      <path d="M10 10 L3.64 3.64 A9 9 0 0 1 10 1 Z" fill="currentColor" opacity="0.25" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link href="/" className="brand">
      <BrandMark />
      SpinOnce
    </Link>
  );
}

const STATUS: Record<DrawStatus, { label: string; dot: string }> = {
  draft: { label: "Draft", dot: "" },
  locked: { label: "Locked · not spun yet", dot: "dot-locked" },
  spun: { label: "Done", dot: "dot-done" },
};

export function StatusTag({ status, spinning }: { status: DrawStatus; spinning?: boolean }) {
  const s = spinning ? { label: "Spinning", dot: "dot-live" } : STATUS[status];
  return (
    <span className="tag">
      <span className={`dot ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

export function LiveStatus({ live, watching }: { live: boolean; watching: number | null }) {
  return (
    <span className="live-status">
      <span className={`dot ${live ? "dot-live" : "dot-done"}`} aria-hidden />
      <strong>{live ? "Live" : "Finished"}</strong>
      {watching !== null && <span>· {watching} watching</span>}
    </span>
  );
}

export function EntriesTable({ entries, palette, winner }: { entries: Entry[]; palette?: PaletteName; winner?: number }) {
  const pct = chances(entries);
  const total = entries.reduce((a, e) => a + (Number.isFinite(e.weight) ? e.weight : 0), 0);
  return (
    <div className="card">
      <ul className="rows">
        {entries.map((e, i) => (
          <li key={i} className={winner === i ? "winner-row" : winner !== undefined ? "dim" : ""}>
            <span className="name">
              <Avatar entry={e} color={entryColor(entries, i, palette)} />
              <span>{e.name || <em className="muted">Unnamed</em>}</span>
            </span>
            <span className="num">×{e.weight}</span>
            <span className="num">{pct[i].toFixed(pct[i] < 10 ? 1 : 0)}%</span>
          </li>
        ))}
      </ul>
      <div className="rows-foot">
        <span>{entries.length} outcomes</span>
        <span>{total} tickets</span>
      </div>
    </div>
  );
}

export function CopyLink({ url, label = "Copy link", className = "btn btn-ghost" }: { url?: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(url ?? window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

const fmt = (ms: number) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(ms));

export function Time({ ms }: { ms: number | null | undefined }) {
  // Shown in the viewer's own time zone, so only after hydration.
  const mounted = useMounted();
  if (!ms) return <span className="when">—</span>;
  if (!mounted) return <time dateTime={new Date(ms).toISOString()}>{"\u00a0"}</time>;
  return <time dateTime={new Date(ms).toISOString()}>{fmt(ms)}</time>;
}

export function Avatar({ entry, color, size = 26 }: { entry: Entry; color: string; size?: number }) {
  const style = { width: size, height: size };
  return entry.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={entry.image} alt="" style={style} />
  ) : (
    <span className="avatar avatar-dot" style={{ ...style, background: color }} aria-hidden />
  );
}

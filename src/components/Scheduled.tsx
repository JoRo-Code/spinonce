"use client";
import { useEffect, useState } from "react";
import { LEAD_MS } from "@/lib/draw";

const fmtTime = (ms: number) =>
  new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

function left(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return `${d}d ${h}h ${p(m)}m`;
  if (h > 0) return `${h}:${p(m)}:${p(sec)}`;
  return `${m}:${p(sec)}`;
}

/** Countdown to a scheduled spin, in server time. */
export function ScheduledCountdown({ at, serverOffset }: { at: number; serverOffset: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() + serverOffset);
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [serverOffset]);
  return (
    <>
      <span className="label">Spins automatically</span>
      <span className="readout-count num">{now === null ? "\u00a0" : left(at - now)}</span>
      <span className="fine">{now === null ? "\u00a0" : fmtTime(at)}</span>
    </>
  );
}

/**
 * Every open viewer asks the server to spin when the time comes; the server
 * only does it once, and only when the scheduled moment has arrived. A little
 * jitter spreads the requests from many viewers.
 */
export function useScheduledTrigger(id: string, at: number | null | undefined, active: boolean, serverOffset: number) {
  useEffect(() => {
    if (!active || !at) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const fire = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`/api/draws/${id}/auto-spin`, { method: "POST" });
        // 425: our clock is a little ahead of the server's. Try again shortly.
        if (res.status === 425 && tries++ < 20) timer = setTimeout(fire, 700);
        else if (res.status >= 500 && tries++ < 20) timer = setTimeout(fire, 1500);
      } catch {
        if (tries++ < 20) timer = setTimeout(fire, 1500);
      }
    };
    const wait = at - LEAD_MS - (Date.now() + serverOffset) + Math.random() * 600;
    // setTimeout can't wait longer than ~24.8 days; re-arm by re-rendering long before that matters.
    timer = setTimeout(fire, Math.min(Math.max(0, wait), 2 ** 31 - 1));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, at, active, serverOffset]);
}

"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DemoWheel } from "./DemoWheel";
import { buildSlices, LIMITS, parseList, validateEntries } from "@/lib/draw";
import { TestSpin } from "./TestSpin";
import { useStartDraw } from "./StartDraw";
import { Spinner } from "./Spinner";

const KEY = "spinonce:play";
const EXAMPLE = "Amalia, 3\nBenjamin, 2\nMaria, 2\nLiam\nAlex";

// The visitor's own list survives a reload; read it once, without a hydration mismatch.
const subscribe = () => () => {};
const savedList = () => localStorage.getItem(KEY);

/**
 * The landing page wheel: type a list, spin it right here. Nothing is saved or
 * shared. "Make it official" turns the same list into a real draw.
 */
export function PlayWheel() {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" className="try-wheel" onClick={() => setOpen(true)} aria-label="Try the wheel yourself">
        <DemoWheel />
        <span className="try-hint" aria-hidden>
          Try it yourself
        </span>
      </button>
    );
  return <Playground onClose={() => setOpen(false)} />;
}

function Playground({ onClose }: { onClose: () => void }) {
  const listRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => listRef.current?.focus({ preventScroll: true }), []);
  const saved = useSyncExternalStore(subscribe, savedList, () => null);
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? saved ?? EXAMPLE;
  const entries = useMemo(() => parseList(text), [text]);
  // Past the limit, keep spinning the first ones; the message explains.
  const slices = useMemo(() => buildSlices(entries.slice(0, LIMITS.entriesMax)), [entries]);
  const problem = entries.length < 2 ? "Add at least two names." : (validateEntries("Draw", entries)[0] ?? null);
  const { start, busy, error } = useStartDraw();

  const change = (v: string) => {
    setEdited(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* private mode */
    }
  };

  return (
    <div className="play">
      <div className="play-wheel">
        <TestSpin entries={entries.slice(0, LIMITS.entriesMax)} slices={slices} labels={{ first: "Spin", again: "Spin again" }} note="Just for fun. Nothing is saved." />
      </div>
      <div className="play-side">
        <div className="play-head">
          <label className="label" htmlFor="play-list">Your list</label>
          <button type="button" className="link" onClick={onClose}>Close</button>
        </div>
        <textarea
          id="play-list"
          ref={listRef}
          className="input list-input"
          value={text}
          onChange={(e) => change(e.target.value)}
          rows={8}
          spellCheck={false}
        />
        <p className="fine">One name per line. “Amalia, 3” gives Amalia three tickets.</p>
        {problem && entries.length > 0 && <p className="error">{problem}</p>}
        <div className="play-cta">
          <button className="btn btn-primary" disabled={busy || !!problem} onClick={() => start({ entries })}>
            {busy ? <><Spinner size={18} mono />Creating</> : "Make it official"}
          </button>
          <p className="fine">Lock this list, share the link, and spin once while everyone watches.</p>
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    </div>
  );
}

"use client";
import { useSyncExternalStore } from "react";
import { setSound, soundOn, subscribeSound } from "@/lib/sound";

/** Browsers only play audio after a tap, so sound is opt-in per visit. */
export function SoundToggle() {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => false);
  return (
    <button className={`sound-btn ${on ? "on" : ""}`} onClick={() => setSound(!on)} aria-pressed={on} aria-label={on ? "Sound on" : "Sound off"}>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
        <path d="M2 6h3l4-3v10L5 10H2z" fill="currentColor" />
        {on ? (
          <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        ) : (
          <path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        )}
      </svg>
      <span className="sound-label">{on ? "Sound on" : "Sound"}</span>
    </button>
  );
}

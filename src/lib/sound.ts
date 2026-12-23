"use client";
// Tiny synthesised sounds (no audio files). Browsers only allow audio after a
// user gesture, so the context is created when the viewer turns sound on.

const KEY = "spinonce:sound";
let ctx: AudioContext | null = null;
let lastTick = 0;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  return ctx !== null && ctx.state === "running";
}

export function subscribeSound(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function setSound(on: boolean) {
  if (on) {
    ctx ??= new AudioContext();
    await ctx.resume();
    localStorage.setItem(KEY, "1");
  } else {
    await ctx?.suspend();
    localStorage.removeItem(KEY);
  }
  listeners.forEach((l) => l());
}

/** Whether the viewer turned sound on last time (it still needs a tap to start). */
export const wantsSound = () => typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";

/** A short wooden click, like a flapper hitting a peg. */
export function tick() {
  if (!soundOn() || !ctx) return;
  const now = ctx.currentTime;
  if (now - lastTick < 0.028) return; // at full speed, don't turn into a buzz
  lastTick = now;
  const len = Math.floor(ctx.sampleRate * 0.012);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 2400;
  band.Q.value = 1.2;
  const gain = ctx.createGain();
  gain.gain.value = 0.55;
  src.connect(band).connect(gain).connect(ctx.destination);
  src.start(now);
}

/** A short rising chord for the winner. */
export function fanfare() {
  if (!soundOn() || !ctx) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    const t = now + i * 0.09;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(ctx!.destination);
    o.start(t);
    o.stop(t + 1);
  });
}

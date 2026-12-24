"use client";
import { useEffect, useRef } from "react";

type P = { x: number; y: number; vy: number; vx: number; r: number; vr: number; w: number; h: number; c: string; wob: number; dot: boolean };

/**
 * A gentle, endless confetti fall behind the page content, for a finished draw.
 * Light on purpose: few pieces, slow, paused by the browser when the tab is hidden.
 */
export function ConfettiRain({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef(colors);
  useEffect(() => {
    colorsRef.current = colors;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext("2d")!;
    let W = 0;
    let H = 0;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size);

    const pick = () => {
      const p = [...colorsRef.current, "#151515", "#ffd166"];
      return p[Math.floor(Math.random() * p.length)];
    };
    const make = (anywhere: boolean): P => ({
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : -20 - Math.random() * 60,
      vy: 0.6 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 0.4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.06,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      c: pick(),
      wob: Math.random() * 10,
      dot: Math.random() < 0.3,
    });
    const count = Math.round(Math.min(70, Math.max(24, W / 22)));
    const parts = Array.from({ length: count }, () => make(true));

    let raf = 0;
    let fade = 0;
    const step = () => {
      fade = Math.min(1, fade + 0.02);
      g.clearRect(0, 0, W, H);
      g.globalAlpha = 0.85 * fade;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.wob += 0.03;
        p.x += p.vx + Math.sin(p.wob) * 0.35;
        p.y += p.vy;
        p.r += p.vr;
        if (p.y > H + 20) parts[i] = make(false);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.r);
        g.fillStyle = p.c;
        if (p.dot) {
          g.beginPath();
          g.arc(0, 0, p.h * 0.6, 0, Math.PI * 2);
          g.fill();
        } else {
          g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.wob * 2)) + 1);
        }
        g.restore();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, []);

  return <canvas ref={ref} className="confetti-rain" aria-hidden />;
}

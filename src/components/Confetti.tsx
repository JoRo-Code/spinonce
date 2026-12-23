"use client";
import { useEffect, useRef } from "react";

type P = {
  x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number;
  c: string; shape: "rect" | "dot" | "ribbon"; wobble: number; drag: number;
};

/**
 * A celebration in three waves: cannons from both bottom corners, a shower
 * from the top, then a second volley. Removes itself after ~6 s.
 */
export function Confetti({ colors, fire }: { colors: string[]; fire: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef(colors);
  useEffect(() => {
    colorsRef.current = colors;
  });
  useEffect(() => {
    if (!fire || !ref.current) return;
    const canvas = ref.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const g = canvas.getContext("2d")!;
    g.scale(dpr, dpr);
    const palette = [...colorsRef.current, "#151515", "#ffffff", "#ffd166"];
    const pick = () => palette[Math.floor(Math.random() * palette.length)];
    const shape = (): P["shape"] => (Math.random() < 0.55 ? "rect" : Math.random() < 0.6 ? "dot" : "ribbon");
    const parts: P[] = [];
    const scale = Math.min(1.4, Math.max(0.6, W / 1000));

    const cannon = (fromLeft: boolean, count: number) => {
      for (let i = 0; i < count; i++) {
        // Aim up and inwards, 15–45° off vertical.
        const tilt = 0.26 + Math.random() * 0.52;
        const speed = (16 + Math.random() * 14) * scale;
        parts.push({
          x: fromLeft ? 0 : W, y: H + 10,
          vx: (fromLeft ? 1 : -1) * Math.sin(tilt) * speed, vy: -Math.cos(tilt) * speed,
          r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
          w: 7 + Math.random() * 7, h: 4 + Math.random() * 5, c: pick(), shape: shape(),
          wobble: Math.random() * 10, drag: 0.985 + Math.random() * 0.01,
        });
      }
    };
    const shower = (count: number) => {
      for (let i = 0; i < count; i++) {
        parts.push({
          x: Math.random() * W, y: -20 - Math.random() * H * 0.4,
          vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
          r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
          w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, c: pick(), shape: shape(),
          wobble: Math.random() * 10, drag: 0.99,
        });
      }
    };

    const n = Math.round(120 * scale);
    cannon(true, n);
    cannon(false, n);
    const t1 = setTimeout(() => shower(Math.round(160 * scale)), 500);
    const t2 = setTimeout(() => {
      cannon(true, Math.round(n * 0.7));
      cannon(false, Math.round(n * 0.7));
    }, 1300);

    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, W, H);
      const fade = Math.max(0, 1 - Math.max(0, t - 4.8) / 1.2);
      for (const p of parts) {
        p.vy = Math.min(p.vy + 0.32, 7); // terminal velocity: confetti flutters down
        p.vx *= p.drag;
        p.wobble += 0.12;
        p.x += p.vx + Math.sin(p.wobble) * 0.6;
        p.y += p.vy;
        p.r += p.vr;
        if (p.y > H + 40) continue;
        g.save();
        g.globalAlpha = fade;
        g.translate(p.x, p.y);
        g.rotate(p.r);
        g.fillStyle = p.c;
        if (p.shape === "dot") {
          g.beginPath();
          g.arc(0, 0, p.h * 0.7, 0, Math.PI * 2);
          g.fill();
        } else if (p.shape === "ribbon") {
          g.fillRect(-p.w, -1.2, p.w * 2 * Math.abs(Math.cos(p.wobble)) + 2, 2.4);
        } else {
          g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
        }
        if (p.c === "#ffffff") {
          g.strokeStyle = "rgba(0,0,0,0.12)";
          g.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        g.restore();
      }
      if (t < 6) raf = requestAnimationFrame(step);
      else g.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [fire]);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}

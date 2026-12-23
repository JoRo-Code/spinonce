"use client";
import { inkOn, resolveTheme, type Theme } from "@/lib/draw";
import { Brand } from "./bits";

export function Shell({ children, right, theme }: { children: React.ReactNode; right?: React.ReactNode; theme?: Theme | null }) {
  const t = resolveTheme(theme);
  const vars = { "--accent": t.accent, "--accent-ink": inkOn(t.accent) } as React.CSSProperties;
  return (
    <div style={vars}>
      <main className="shell">
        <header className="topbar">
          {t.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logo} alt="" className="host-logo" />
          ) : (
            <Brand />
          )}
          {right}
        </header>
        {children}
        {t.logo && (
          <footer className="powered">
            Runs on <Brand />
          </footer>
        )}
      </main>
    </div>
  );
}

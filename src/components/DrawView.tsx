"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, toDraw } from "@/lib/firebase";
import { useIsHost, usePrefersReducedMotion, usePresence, useServerOffset } from "@/lib/hooks";
import { hostFetch } from "@/lib/hostKeys";
import { buildSlices, canonicalList, entryColor, hashList, resolveTheme, sliceUnderPointer, type Draw, type Theme } from "@/lib/draw";
import { SpinStage, type Phase } from "./SpinStage";
import { Avatar, Brand, CopyLink, Legend, LivePill, StatusBadge, Time } from "./bits";

type Load = { state: "loading" } | { state: "missing" } | { state: "private" } | { state: "ok"; draw: Draw };

export function DrawView({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const isOwner = useIsHost(id);
  const offset = useServerOffset();
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("waiting");

  useEffect(
    () =>
      onSnapshot(
        doc(db, "draws", id),
        (snap) => {
          const d = toDraw(snap);
          setLoad(d ? { state: "ok", draw: d } : { state: "missing" });
        },
        (err) => setLoad(err.code === "permission-denied" ? { state: "private" } : { state: "missing" }),
      ),
    [id],
  );

  const draw = load.state === "ok" ? load.draw : null;
  const watching = usePresence(id, !!draw && draw.status !== "draft");

  if (load.state === "loading") return <Shell><p className="muted center pad">Loading draw…</p></Shell>;
  if (load.state === "missing") return <Shell><Empty title="Draw not found" text="Check the link and try again." /></Shell>;
  if (load.state === "private" || !draw)
    return (
      <Shell>
        <Empty title="Not public yet" text="The host hasn't locked this draw yet. This page will work once the list is locked." />
        {isOwner && (
          <p className="center">
            <Link href={`/host/d/${id}`}>Continue editing your draft →</Link>
          </p>
        )}
      </Shell>
    );

  const slices = draw.slices ?? buildSlices(draw.entries);
  const done = draw.status === "spun" && phase === "done";
  const live = draw.status !== "spun" || phase !== "done";

  return (
    <Shell theme={draw.theme} right={draw.status !== "draft" && <LivePill live={live} watching={watching} />}>
      <section className="hero">
        <div className="hero-meta">
          <StatusBadge status={draw.status} />
          <span className="muted">Live draw</span>
        </div>
        <h1>{draw.title || "Untitled draw"}</h1>
      </section>

      <section className="stage">
        <SpinStage
          entries={draw.entries}
          slices={slices}
          result={draw.result}
          spunAt={draw.spunAt}
          serverOffset={offset}
          reducedMotion={reduced}
          onPhase={setPhase}
          idleLabel={draw.status === "locked" ? "Ready" : "Draft"}
        />
        {draw.status === "locked" && <StageCaption isOwner={isOwner} id={draw.id} />}
      </section>

      {done && draw.result && (
        <section className="winner-card" aria-live="polite">
          <Avatar entry={draw.entries[draw.result.entryIndex]} color={entryColor(draw.entries, draw.result.entryIndex)} size={72} />
          <div>
            <div className="winner-kicker">Winner</div>
            <div className="winner-name">{draw.result.name}</div>
            <div className="winner-time">
              Drawn <Time ms={draw.spunAt} />
            </div>
          </div>
        </section>
      )}

      <div className="actions">
        <CopyLink />
      </div>

      <section className="panel">
        <h2>Entries</h2>
        <Legend entries={draw.entries} winner={done ? draw.result?.entryIndex : undefined} />
      </section>

      {draw.status !== "draft" && <AuditLog draw={draw} revealed={done} />}
      {draw.hash && <Verify draw={draw} revealed={done} />}
    </Shell>
  );
}

function StageCaption({ isOwner, id }: { isOwner: boolean; id: string }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  if (!isOwner) return <p className="stage-caption">The list is locked. Waiting for the host to spin…</p>;
  const spin = async () => {
    setStep("busy");
    setError(null);
    try {
      await hostFetch(id, "/spin", { method: "POST" });
    } catch (e) {
      setError((e as Error).message);
      setStep("idle");
    }
  };
  return (
    <div className="stage-caption">
      {step === "idle" && (
        <button className="btn btn-primary btn-big" onClick={() => setStep("confirm")}>
          Spin the wheel
        </button>
      )}
      {step === "confirm" && (
        <div className="confirm">
          <p>The wheel can only be spun once, and everyone watching sees it live. Ready?</p>
          <div className="row">
            <button className="btn btn-primary" onClick={spin}>Spin now</button>
            <button className="btn btn-ghost" onClick={() => setStep("idle")}>Cancel</button>
          </div>
        </div>
      )}
      {step === "busy" && <p className="muted">Spinning…</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function AuditLog({ draw, revealed }: { draw: Draw; revealed: boolean }) {
  const slices = draw.slices?.length ?? 0;
  const winnerAt = draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs + draw.result.spinMs : null;
  return (
    <section className="panel">
      <h2>Audit log</h2>
      <ol className="audit">
        <li>
          <span className="audit-what">Draw created</span>
          <Time ms={draw.createdAt} />
        </li>
        <li>
          <span className="audit-what">
            List locked · {draw.entries.length} entries, {slices} slices
            <code className="hash" title={draw.hash}>sha256 {draw.hash?.slice(0, 16)}…</code>
          </span>
          <Time ms={draw.lockedAt} />
        </li>
        {draw.spunAt ? (
          <>
            <li>
              <span className="audit-what">Wheel spun (once)</span>
              <Time ms={draw.spunAt} />
            </li>
            <li>
              <span className="audit-what">
                Winner: {revealed ? <strong>{draw.result?.name}</strong> : <span className="muted">revealed when the wheel stops</span>}
              </span>
              {revealed ? <Time ms={winnerAt} /> : <span className="muted">…</span>}
            </li>
          </>
        ) : (
          <li className="audit-pending">
            <span className="audit-what">Waiting for the spin</span>
          </li>
        )}
      </ol>
      <p className="fine">Times are shown in your local time zone.</p>
    </section>
  );
}

type Check = { label: string; ok: boolean };

function Verify({ draw, revealed }: { draw: Draw; revealed: boolean }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const text = canonicalList(
    draw.entries.map((e) => ({ name: e.name, weight: e.weight })),
    draw.slices ?? [],
  );

  const run = async () => {
    const out: Check[] = [];
    const rebuilt = buildSlices(draw.entries);
    out.push({
      label: "Slice order follows the published rule (round-robin by weight)",
      ok: JSON.stringify(rebuilt) === JSON.stringify(draw.slices),
    });
    out.push({ label: "SHA-256 of the list matches the hash published at lock time", ok: (await hashList(draw.entries, draw.slices ?? [])) === draw.hash });
    if (draw.result && revealed) {
      const n = draw.slices?.length ?? 0;
      out.push({
        label: `Final wheel angle (${draw.result.rotation.toFixed(2)}°) puts slice #${draw.result.sliceIndex + 1} under the pointer`,
        ok: sliceUnderPointer(draw.result.rotation, n) === draw.result.sliceIndex,
      });
      out.push({
        label: `Slice #${draw.result.sliceIndex + 1} belongs to ${draw.result.name}`,
        ok: draw.slices?.[draw.result.sliceIndex] === draw.result.entryIndex && draw.entries[draw.result.entryIndex]?.name === draw.result.name,
      });
    }
    setChecks(out);
  };

  return (
    <section className="panel">
      <h2>Verify</h2>
      <p className="fine">
        When the list was locked, its SHA-256 fingerprint was stored and can never change afterwards:
      </p>
      <code className="hash hash-full">{draw.hash}</code>
      <div className="row">
        <button className="btn btn-ghost" onClick={run}>Check it in my browser</button>
      </div>
      {checks && (
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? "ok" : "bad"}>
              <span aria-hidden>{c.ok ? "✓" : "✗"}</span> {c.label}
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>Exact text that is hashed</summary>
        <pre className="canon">{text}</pre>
        <p className="fine">
          Check it yourself: save the text above to a file without a trailing newline and run <code>shasum -a 256 file</code>.
        </p>
      </details>
    </section>
  );
}

export function Shell({ children, right, theme }: { children: React.ReactNode; right?: React.ReactNode; theme?: Theme | null }) {
  const t = resolveTheme(theme);
  const vars = { "--bg": t.bg, "--accent": t.accent } as React.CSSProperties;
  return (
    <div className="theme-root" style={vars}>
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
            <Brand />
          </footer>
        )}
      </main>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
  );
}

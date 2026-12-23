"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, toDraw } from "@/lib/firebase";
import { useIsHost, usePrefersReducedMotion, usePresence, useServerOffset } from "@/lib/hooks";
import { hostFetch } from "@/lib/hostKeys";
import {
  buildSlices, canonicalList, hashList, inkOn, resolveTheme, sliceUnderPointer, type Draw, type Theme,
} from "@/lib/draw";
import { SpinStage, type Phase } from "./SpinStage";
import { ScheduledCountdown, useScheduledTrigger } from "./Scheduled";
import { Brand, CopyLink, EntriesTable, LiveStatus, StatusTag, Time } from "./bits";

type Load = { state: "loading" } | { state: "missing" } | { state: "private" } | { state: "ok"; draw: Draw };

export function DrawView({ id }: { id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const isHost = useIsHost(id);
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
  useScheduledTrigger(id, draw?.scheduledAt, draw?.status === "locked", offset);

  if (load.state === "loading") return <Shell><p className="muted center pad">Loading…</p></Shell>;
  if (load.state === "missing") return <Shell><Empty title="Draw not found" text="Check the link and try again." /></Shell>;
  if (load.state === "private" || !draw)
    return (
      <Shell>
        <Empty title="Not public yet" text="The host hasn’t locked this draw yet. This page opens once the list is locked." />
        {isHost && (
          <p className="center">
            <Link href={`/host/d/${id}`} className="btn btn-primary">Continue editing</Link>
          </p>
        )}
      </Shell>
    );

  const theme = resolveTheme(draw.theme);
  const slices = draw.slices ?? buildSlices(draw.entries);
  const done = draw.status === "spun" && phase === "done";
  const live = !done;

  return (
    <Shell theme={draw.theme} right={<LiveStatus live={live} watching={watching} />}>
      <div className="narrow">
        <header className="draw-head">
          <StatusTag status={draw.status} />
          <h1>{draw.title || "Untitled draw"}</h1>
        </header>

        <section className="stage">
          <SpinStage
            entries={draw.entries}
            slices={slices}
            palette={theme.palette}
            result={draw.result}
            spunAt={draw.spunAt}
            serverOffset={offset}
            reducedMotion={reduced}
            onPhase={setPhase}
            after={
              <p className="fine">
                Drawn <Time ms={draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs : draw.spunAt} />
              </p>
            }
            idle={
              draw.status === "locked" &&
              (draw.scheduledAt ? (
                <ScheduledCountdown at={draw.scheduledAt} serverOffset={offset} />
              ) : isHost ? (
                <HostSpin id={draw.id} />
              ) : (
                <p className="muted">Waiting for the host to spin.</p>
              ))
            }
          />
        </section>

        <div className="row" style={{ justifyContent: "center", marginTop: 24 }}>
          <CopyLink label="Copy link to this draw" />
        </div>

        <section className="section">
          <div className="section-head">
            <h2>Entries</h2>
            <span className="fine">Each ticket is one slice</span>
          </div>
          <EntriesTable entries={draw.entries} palette={theme.palette} winner={done ? draw.result?.entryIndex : undefined} />
        </section>

        {draw.status !== "draft" && <Record draw={draw} revealed={done} />}
      </div>
    </Shell>
  );
}

function HostSpin({ id }: { id: string }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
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
    <div className="host-bar">
      {step === "idle" && (
        <button className="btn btn-accent btn-lg" onClick={() => setStep("confirm")}>
          Spin the wheel
        </button>
      )}
      {step === "confirm" && (
        <div className="card confirm">
          <p>The wheel can only be spun once, and everyone watching sees it live.</p>
          <div className="row">
            <button className="btn btn-accent" onClick={spin}>Spin now</button>
            <button className="btn btn-quiet" onClick={() => setStep("idle")}>Cancel</button>
          </div>
        </div>
      )}
      {step === "busy" && <p className="muted">Spinning…</p>}
      {error && <p className="error">{error}</p>}
      {step === "idle" && <p className="fine">Only you see this button.</p>}
    </div>
  );
}

function Record({ draw, revealed }: { draw: Draw; revealed: boolean }) {
  const slices = draw.slices?.length ?? 0;
  const winnerAt = draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs + draw.result.spinMs : null;
  return (
    <section className="section">
      <div className="section-head">
        <h2>Record</h2>
        <span className="fine">Your local time</span>
      </div>
      <div className="card">
        <ol className="record">
          <li>
            <span className="what">Created</span>
            <Time ms={draw.createdAt} />
          </li>
          <li>
            <span className="what">
              List locked
              <span className="sub">
                {draw.entries.length} outcomes · {slices} slices
              </span>
            </span>
            <Time ms={draw.lockedAt} />
          </li>
          {draw.scheduledAt && (
            <li>
              <span className="what">
                Spin time fixed
                <span className="sub">Set before locking, can’t be changed</span>
              </span>
              <Time ms={draw.scheduledAt} />
            </li>
          )}
          {draw.spunAt ? (
            <>
              <li>
                <span className="what">{draw.scheduledAt ? "Wheel spun automatically, once" : "Wheel spun, once"}</span>
                <Time ms={draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs : draw.spunAt} />
              </li>
              <li>
                <span className="what">
                  Winner
                  <span className="sub">{revealed ? draw.result?.name : "Revealed when the wheel stops"}</span>
                </span>
                {revealed ? <Time ms={winnerAt} /> : <span className="when">…</span>}
              </li>
            </>
          ) : (
            <li>
              <span className="what pending">Waiting for the spin</span>
            </li>
          )}
        </ol>
        {draw.hash && <Verify draw={draw} revealed={revealed} />}
      </div>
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
    out.push({ label: "Slice order follows the published rule", ok: JSON.stringify(buildSlices(draw.entries)) === JSON.stringify(draw.slices) });
    out.push({ label: "List matches the fingerprint published at lock time", ok: (await hashList(draw.entries, draw.slices ?? [])) === draw.hash });
    if (draw.result && revealed) {
      const n = draw.slices?.length ?? 0;
      out.push({
        label: `The final angle points at slice ${draw.result.sliceIndex + 1}`,
        ok: sliceUnderPointer(draw.result.rotation, n) === draw.result.sliceIndex,
      });
      out.push({
        label: `Slice ${draw.result.sliceIndex + 1} belongs to ${draw.result.name}`,
        ok: draw.slices?.[draw.result.sliceIndex] === draw.result.entryIndex && draw.entries[draw.result.entryIndex]?.name === draw.result.name,
      });
    }
    setChecks(out);
  };

  return (
    <div className="verify">
      <div className="stack" style={{ gap: 4 }}>
        <span className="fine">SHA-256 fingerprint of the locked list</span>
        <code className="hash">{draw.hash}</code>
      </div>
      {checks ? (
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.label} className={c.ok ? "ok" : "bad"}>{c.label}</li>
          ))}
        </ul>
      ) : (
        <button className="btn btn-ghost btn-sm" onClick={run}>Verify in your browser</button>
      )}
      <details>
        <summary>What exactly is hashed?</summary>
        <pre className="canon">{text}</pre>
        <p className="fine">
          Save this text to a file without a trailing newline and run <code>shasum -a 256 file</code>.
        </p>
      </details>
    </div>
  );
}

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

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
  );
}

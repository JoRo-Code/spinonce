"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, toDraw } from "@/lib/firebase";
import { useIsHost, usePresence, useServerOffset } from "@/lib/hooks";
import { usePrefersReducedMotion } from "@/lib/ui-hooks";
import { Shell } from "./Shell";
import { hostFetch } from "@/lib/hostKeys";
import {
  buildSlices, canonicalList, entryColor, hashList, resolveTheme, sliceUnderPointer, type Draw, type SpinResult,
} from "@/lib/draw";
import { SpinStage, type Phase } from "./SpinStage";
import { practiceResult } from "./TestSpin";
import { Confetti } from "./Confetti";
import { ConfettiRain } from "./ConfettiRain";
import { SoundToggle } from "./SoundToggle";
import { ScheduledCountdown, useScheduledTrigger } from "./Scheduled";
import { CopyLink, EntriesTable, LiveStatus, StatusTag, Time } from "./bits";
import { PageSpinner, Spinner } from "./Spinner";

type Load = { state: "loading" } | { state: "missing" } | { state: "private" } | { state: "ok"; draw: Draw };

/**
 * The public draw page. With `preview`, it shows a draft exactly as viewers will
 * see it once locked: no live sync, no presence, nothing triggered on the server,
 * and spins are local practice spins.
 */
export function DrawView({ id, initial, preview }: { id: string; initial?: Draw | null; preview?: Draw }) {
  const [loaded, setLoad] = useState<Load>(initial ? { state: "ok", draw: initial } : { state: "loading" });
  const load: Load = preview ? { state: "ok", draw: preview } : loaded;
  const [practice, setPractice] = useState<{ result: SpinResult; spunAt: number } | null>(null);
  const isHost = useIsHost(id);
  const offset = useServerOffset();
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("waiting");
  // Once a viewer has seen the result, it stays revealed (also during a replay).
  const [revealedOnce, setRevealedOnce] = useState(false);
  // Server time a replay was started at; the replay is the exact same animation, run again.
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (preview) return;
    return onSnapshot(
        doc(db, "draws", id),
        (snap) => {
          const d = toDraw(snap);
          setLoad(d ? { state: "ok", draw: d } : { state: "missing" });
        },
      (err) => setLoad(err.code === "permission-denied" ? { state: "private" } : { state: "missing" }),
    );
  }, [id, preview]);

  const draw = load.state === "ok" ? load.draw : null;
  const watching = usePresence(id, !preview && !!draw && draw.status !== "draft");
  useScheduledTrigger(id, draw?.scheduledAt, !preview && draw?.status === "locked", offset);

  if (load.state === "loading") return <Shell><PageSpinner /></Shell>;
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
  const done = draw.status === "spun" && (phase === "done" || revealedOnce);
  const live = !done;
  const replaying = replayAt !== null && phase !== "done";

  return (
    <Shell
      theme={draw.theme}
      right={
        <span className={`topbar-right ${draw.cover ? "on-photo" : ""}`}>
          {draw.status !== "spun" || phase !== "done" || replaying ? <SoundToggle /> : null}
          <LiveStatus live={live} watching={watching} />
        </span>
      }
    >
      {!reduced && <Confetti fire={burst} colors={draw.entries.map((_, i) => entryColor(draw.entries, i, theme.palette))} />}
      {draw.cover && (
        // The host's cover photo, softly behind the top of the page.
        <div className="draw-backdrop" aria-hidden>
          <div className="draw-backdrop-img" style={{ backgroundImage: `url("${draw.cover}")` }} />
        </div>
      )}
      {/* After the backdrop, so it paints on top of it. */}
      {!reduced && phase === "done" && !replaying && (preview ? !!practice : !!draw.result) && (
        <ConfettiRain colors={draw.entries.map((_, i) => entryColor(draw.entries, i, theme.palette))} />
      )}
      <div className={`narrow ${draw.cover ? "on-photo" : ""}`}>
        <header className="draw-head">
          {replaying ? (
            <span className="tag">
              <span className="dot dot-live" aria-hidden />
              Replay
            </span>
          ) : (
            <StatusTag status={draw.status} spinning={draw.status === "spun" && !done} />
          )}
          <h1>{draw.title || "Untitled draw"}</h1>
          {draw.hash && draw.lockedAt && (
            <p className="proof-line">
              List locked <Time ms={draw.lockedAt} /> · fingerprint{" "}
              <a href="#record" className="hash-short">{draw.hash.slice(0, 10)}…</a>
            </p>
          )}
        </header>

        <section className="stage">
          <SpinStage
            entries={draw.entries}
            slices={slices}
            palette={theme.palette}
            key={practice ? practice.spunAt : "live"}
            result={preview ? practice?.result : draw.result}
            spunAt={preview ? practice?.spunAt : (replayAt ?? draw.spunAt)}
            serverOffset={offset}
            reducedMotion={reduced}
            onPhase={(p) => {
              setPhase(p);
              if (p === "done") setRevealedOnce(true);
            }}
            onLanded={() => setBurst((b) => b + 1)}
            after={
              preview ? (
                <div className="stack center" style={{ gap: 10, alignItems: "center" }}>
                  <p className="fine">Practice spin. In the real draw the server picks the winner.</p>
                  <button className="btn btn-ghost btn-sm" onClick={() => setPractice(null)}>Reset</button>
                </div>
              ) : (
              <p className="fine">
                Drawn <Time ms={draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs : draw.spunAt} />
              </p>
              )
            }
            idle={
              preview ? (
                <div className="stack center" style={{ gap: 14, alignItems: "center" }}>
                  {draw.scheduledAt ? (
                    <ScheduledCountdown at={draw.scheduledAt} serverOffset={offset} />
                  ) : (
                    <p className="muted">Waiting for the host to spin.</p>
                  )}
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={slices.length < 2}
                    onClick={() => setPractice({ result: practiceResult(draw.entries, slices), spunAt: Date.now() + offset })}
                  >
                    Practice spin
                  </button>
                </div>
              ) :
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
          {draw.status === "spun" && draw.result && phase === "done" && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                // Start in 1.5 s, with the same short countdown viewers saw live.
                setReplayAt(Date.now() + offset + 1500 - draw.result!.leadMs);
                window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
              }}
            >
              Watch replay
            </button>
          )}
          {!preview && <CopyLink label="Copy link to this draw" />}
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
      {step === "busy" && <Spinner label="Spinning" />}
      {error && <p className="error">{error}</p>}
      {step === "idle" && <p className="fine">Only you see this button.</p>}
    </div>
  );
}

function Record({ draw, revealed }: { draw: Draw; revealed: boolean }) {
  const slices = draw.slices?.length ?? 0;
  const winnerAt = draw.spunAt && draw.result ? draw.spunAt + draw.result.leadMs + draw.result.spinMs : null;
  return (
    <section className="section" id="record">
      <div className="section-head">
        <h2>Record</h2>
        <span className="fine">Your local time</span>
      </div>
      <p className="record-intro">
        The list was locked and fingerprinted before the spin. The winner is picked once, on the server, with a
        cryptographic random number. Nobody, including the host, can edit, respin or delete a locked draw.
      </p>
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

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </div>
  );
}

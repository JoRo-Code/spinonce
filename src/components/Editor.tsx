"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fileToThumb } from "@/lib/image";
import { forgetHost, hostFetch, hostKeyFor, hostLink, rememberHost } from "@/lib/hostKeys";
import {
  ACCENT_PRESETS, BG_PRESETS, LIMITS, buildSlices, chances, darkEnough, entryColor, isHex, listFromEntries, parseList,
  resolveTheme, sameNeighbours, validateEntries, type Draw, type Entry, type Theme,
} from "@/lib/draw";
import { Wheel } from "./Wheel";
import { Avatar } from "./bits";
import { Shell } from "./DrawView";

const EXAMPLE = "Oscar\nJonas\nJonas\nSophie";

export function Editor({ id }: { id: string }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [theme, setTheme] = useState<Theme>({});
  const [noKey, setNoKey] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [lockStep, setLockStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [lockError, setLockError] = useState<string | null>(null);
  const dirty = useRef(false);

  // Load once; after that this tab is the source of truth while editing.
  useEffect(() => {
    // A host link carries the key in the #fragment: keep it in this browser and tidy the URL.
    const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("key");
    if (fromLink) {
      rememberHost(id, fromLink);
      history.replaceState(null, "", window.location.pathname);
    }
    if (!hostKeyFor(id)) {
      Promise.resolve().then(() => setNoKey(true));
      return;
    }
    hostFetch(id, "")
      .then((d: Draw) => {
        if (d.status !== "draft") return router.replace(`/d/${id}`);
        setTitle(d.title);
        setEntries(d.entries);
        setTheme(d.theme ?? {});
        setText(listFromEntries(d.entries));
        setLoaded(true);
      })
      .catch(() => setNotFound(true));
  }, [id, router]);

  // Autosave.
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      hostFetch(id, "", { method: "PATCH", body: JSON.stringify({ title, entries, theme }) })
        .then(() => {
          setSaveState("saved");
          rememberHost(id, hostKeyFor(id)!, title);
        })
        .catch((e) => {
          console.error(e);
          setSaveState("error");
        });
    }, 600);
    return () => clearTimeout(t);
  }, [title, entries, theme, loaded, id]);

  const edit = {
    title(v: string) {
      dirty.current = true;
      setTitle(v);
    },
    text(v: string) {
      dirty.current = true;
      setText(v);
      setEntries((prev) => parseList(v, prev));
    },
    theme(patch: Theme) {
      dirty.current = true;
      setTheme((t) => ({ ...t, ...patch }));
    },
    /** Change outcomes directly; the list is rewritten to match. */
    entries(next: Entry[]) {
      dirty.current = true;
      const regrouped = parseList(listFromEntries(next), next);
      setEntries(regrouped);
      setText(listFromEntries(regrouped));
    },
  };

  const slices = useMemo(() => buildSlices(entries), [entries]);
  const errors = validateEntries(title, entries);
  const pct = chances(entries);

  const lock = async () => {
    setLockStep("busy");
    setLockError(null);
    try {
      // Make sure the server locks exactly what is on screen.
      await hostFetch(id, "", { method: "PATCH", body: JSON.stringify({ title, entries, theme }) });
      await hostFetch(id, "/lock", { method: "POST" });
      router.push(`/d/${id}`);
    } catch (e) {
      setLockError((e as Error).message);
      setLockStep("idle");
    }
  };

  if (noKey)
    return (
      <Shell>
        <div className="empty">
          <h1>No host access</h1>
          <p className="muted">This browser doesn’t have the host link for this draw. Open the private host link you saved when you created it.</p>
          <Link href={`/d/${id}`}>View the public page</Link>
        </div>
      </Shell>
    );
  if (notFound) return <Shell><div className="empty"><h1>Draw not found</h1><Link href="/host">Back to your draws</Link></div></Shell>;
  if (!loaded) return <Shell><p className="muted center pad">Loading…</p></Shell>;

  return (
    <Shell theme={theme} right={<span className={`save save-${saveState}`}>{saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved" : "Saved"}</span>}>
      <div className="crumbs">
        <Link href="/host">← Your draws</Link>
        <span className="badge badge-draft">Draft</span>
      </div>

      <label className="field">
        <span>Title</span>
        <input
          className="input input-title"
          value={title}
          maxLength={LIMITS.titleMax}
          placeholder="e.g. Christmas raffle 2026"
          onChange={(e) => edit.title(e.target.value)}
        />
      </label>

      <div className="editor-grid">
        <section className="panel">
          <h2>The list</h2>
          <p className="fine">
            One line per ticket. A name that appears more than once gets more slices — three lines of
            “Jonas” means three times the chance.
          </p>
          <textarea
            className="input list-input"
            value={text}
            placeholder={EXAMPLE}
            spellCheck={false}
            rows={10}
            onChange={(e) => edit.text(e.target.value)}
          />
          <div className="fine">
            {text.split("\n").filter((l) => l.trim()).length} lines → {entries.length} outcomes
          </div>
        </section>

        <section className="panel">
          <h2>Outcomes</h2>
          {entries.length === 0 ? (
            <p className="muted">Add names to the list and they show up here.</p>
          ) : (
            <ul className="outcomes">
              {entries.map((e, i) => (
                <Outcome
                  key={e.name}
                  entry={e}
                  index={i}
                  chance={pct[i]}
                  color={entryColor(entries, i)}
                  onChange={(next) => edit.entries(entries.map((x, j) => (j === i ? next : x)))}
                  onRemove={() => edit.entries(entries.filter((_, j) => j !== i))}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      <LookPanel theme={theme} onChange={edit.theme} />

      <HostLinkPanel id={id} />

      <section className="panel preview">
        <h2>Preview</h2>
        <div className="preview-wheel">
          <Wheel entries={entries} slices={slices} label={slices.length ? `${slices.length} slices` : "Empty"} />
        </div>
        {slices.length > 1 && sameNeighbours(slices) > 0 && (
          <p className="fine center">
            One name has most of the tickets, so some of its slices have to sit next to each other.
          </p>
        )}
      </section>

      <section className="panel lockbox">
        <h2>Lock the list</h2>
        <p className="fine">
          Locking freezes the list and publishes its fingerprint. After that nothing can be changed or deleted, and
          the public link goes live. The wheel can then be spun exactly once.
        </p>
        {errors.length > 0 && (
          <ul className="errors">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {lockStep === "idle" && (
          <div className="row">
            <button className="btn btn-primary" disabled={errors.length > 0} onClick={() => setLockStep("confirm")}>
              Lock list
            </button>
            <DeleteDraft id={id} />
          </div>
        )}
        {lockStep === "confirm" && (
          <div className="confirm">
            <p>
              Lock {entries.length} outcomes ({slices.length} slices)? This can’t be undone.
            </p>
            <div className="row">
              <button className="btn btn-primary" onClick={lock}>Yes, lock it</button>
              <button className="btn btn-ghost" onClick={() => setLockStep("idle")}>Cancel</button>
            </div>
          </div>
        )}
        {lockStep === "busy" && <p className="muted">Locking…</p>}
        {lockError && <p className="error">{lockError}</p>}
      </section>
    </Shell>
  );
}

function Outcome({
  entry, chance, color, onChange, onRemove,
}: {
  entry: Entry;
  index: number;
  color: string;
  chance: number;
  onChange: (e: Entry) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(entry.name);
  const [imgError, setImgError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const commitName = () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return setName(entry.name);
    if (n !== entry.name) onChange({ ...entry, name: n });
  };

  return (
    <li className="outcome">
      <button className="avatar-btn" onClick={() => file.current?.click()} title="Add a picture">
        <Avatar entry={entry} color={color} size={44} />
        {!entry.image && <span className="avatar-plus">+</span>}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={async (ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (!f) return;
          setImgError(null);
          try {
            onChange({ ...entry, image: await fileToThumb(f) });
          } catch (e) {
            setImgError((e as Error).message);
          }
        }}
      />
      <div className="outcome-main">
        <input
          className="input input-name"
          value={name}
          maxLength={LIMITS.nameMax}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label="Name"
        />
        <div className="outcome-sub">
          {chance.toFixed(chance < 10 ? 1 : 0)}% chance
          <label className="color-dot" title="Slice colour" style={{ background: color }}>
            <input type="color" value={color.startsWith("#") ? color : "#ff6f59"} onChange={(ev) => onChange({ ...entry, color: ev.target.value })} />
          </label>
          {entry.image && (
            <button className="link" onClick={() => onChange({ ...entry, image: null })}>
              remove picture
            </button>
          )}
        </div>
        {imgError && <div className="error">{imgError}</div>}
      </div>
      <div className="stepper" aria-label="Tickets">
        <button onClick={() => (entry.weight <= 1 ? onRemove() : onChange({ ...entry, weight: entry.weight - 1 }))} aria-label="One ticket less">
          −
        </button>
        <span className="num">×{entry.weight}</span>
        <button
          disabled={entry.weight >= LIMITS.weightMax}
          onClick={() => onChange({ ...entry, weight: entry.weight + 1 })}
          aria-label="One ticket more"
        >
          +
        </button>
      </div>
    </li>
  );
}

function DeleteDraft({ id }: { id: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  return sure ? (
    <span className="row">
      <button
        className="btn btn-danger"
        onClick={async () => {
          await hostFetch(id, "", { method: "DELETE" });
          forgetHost(id);
          router.replace("/host");
        }}
      >
        Delete draft
      </button>
      <button className="btn btn-ghost" onClick={() => setSure(false)}>Keep</button>
    </span>
  ) : (
    <button className="btn btn-ghost" onClick={() => setSure(true)}>Delete…</button>
  );
}

function LookPanel({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const t = resolveTheme(theme);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [bgHint, setBgHint] = useState(false);
  return (
    <section className="panel">
      <h2>Look &amp; feel</h2>
      <div className="look">
        <div>
          <div className="look-label">Background</div>
          <div className="swatches">
            {BG_PRESETS.map((p) => (
              <button key={p.value} className={`swatch-btn ${t.bg === p.value ? "on" : ""}`} style={{ background: p.value }} title={p.name} onClick={() => onChange({ bg: p.value })} />
            ))}
            <label className="swatch-btn swatch-custom" title="Custom colour">
              <input
                type="color"
                value={t.bg}
                onChange={(e) => {
                  const ok = isHex(e.target.value) && darkEnough(e.target.value);
                  setBgHint(!ok);
                  if (ok) onChange({ bg: e.target.value });
                }}
              />
            </label>
          </div>
          {bgHint && <p className="fine">Pick a darker colour so white text stays readable.</p>}
        </div>
        <div>
          <div className="look-label">Accent (pointer &amp; buttons)</div>
          <div className="swatches">
            {ACCENT_PRESETS.map((c) => (
              <button key={c} className={`swatch-btn ${t.accent === c ? "on" : ""}`} style={{ background: c }} onClick={() => onChange({ accent: c })} />
            ))}
            <label className="swatch-btn swatch-custom" title="Custom colour">
              <input type="color" value={t.accent} onChange={(e) => onChange({ accent: e.target.value })} />
            </label>
          </div>
        </div>
        <div>
          <div className="look-label">Your logo</div>
          <div className="row">
            {t.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logo} alt="" className="logo-preview" />
            )}
            <label className="btn btn-ghost">
              {t.logo ? "Replace" : "Upload logo"}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setLogoError(null);
                  try {
                    onChange({ logo: await fileToThumb(f, { square: false }) });
                  } catch (err) {
                    setLogoError((err as Error).message);
                  }
                }}
              />
            </label>
            {t.logo && <button className="link" onClick={() => onChange({ logo: null })}>Remove</button>}
          </div>
          {logoError && <p className="error">{logoError}</p>}
        </div>
      </div>
    </section>
  );
}

function HostLinkPanel({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="panel">
      <h2>Your host link</h2>
      <p className="fine">
        There are no accounts. This private link is what lets you edit, lock and spin, so save it somewhere (it’s also
        remembered in this browser). Don’t share it. Viewers get the public link once the list is locked.
      </p>
      <button
        className="btn btn-ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(hostLink(id, hostKeyFor(id)!));
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? "Host link copied ✓" : "Copy private host link"}
      </button>
    </section>
  );
}

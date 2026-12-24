"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { fileToThumb } from "@/lib/image";
import { forgetHost, hostFetch, hostKeyFor, hostLink, rememberHost } from "@/lib/hostKeys";
import {
  ACCENT_PRESETS, LIMITS, PALETTES, buildSlices, chances, entryColor, listFromEntries, parseList, resolveTheme,
  validateEntries, type Draw, type Entry, type PaletteName, type Theme,
} from "@/lib/draw";
import { TestSpin } from "./TestSpin";
import { LinkPreview } from "./LinkPreview";
import { Avatar } from "./bits";
import { Shell } from "./Shell";
import { useNow } from "@/lib/ui-hooks";
import { PageSpinner, Spinner } from "./Spinner";

const EXAMPLE = "Oscar\nJonas\nJonas\nSophie";

export function Editor({ id }: { id: string }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [noKey, setNoKey] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [theme, setTheme] = useState<Theme>({});
  const [scheduledAt, setScheduledAt] = useState<number | null>(null);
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
        setScheduledAt(d.scheduledAt ?? null);
        setText(listFromEntries(d.entries));
        setLoaded(true);
      })
      .catch(() => setNotFound(true));
  }, [id, router]);

  // Autosave.
  useEffect(() => {
    if (!loaded || !dirty.current) return;
    Promise.resolve().then(() => setSaveState("saving"));
    const t = setTimeout(() => {
      hostFetch(id, "", { method: "PATCH", body: JSON.stringify({ title, entries, theme, scheduledAt, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })
        .then(() => {
          setSaveState("saved");
          rememberHost(id, hostKeyFor(id)!, title);
        })
        .catch(() => setSaveState("error"));
    }, 600);
    return () => clearTimeout(t);
  }, [title, entries, theme, scheduledAt, loaded, id]);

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
    schedule(v: number | null) {
      dirty.current = true;
      setScheduledAt(v);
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

  const t = resolveTheme(theme);
  const slices = useMemo(() => buildSlices(entries), [entries]);
  const now = useNow(10_000);
  const scheduleError =
    scheduledAt !== null && now !== null && scheduledAt < now + 60_000 ? "Pick a spin time at least a minute from now." : null;
  const errors = [...validateEntries(title, entries), ...(scheduleError ? [scheduleError] : [])];
  const pct = chances(entries);

  const [previewing, setPreviewing] = useState(false);
  // Save first, so the preview never misses the last edit.
  const openPreview = async () => {
    setPreviewing(true);
    try {
      dirty.current = false;
      await hostFetch(id, "", { method: "PATCH", body: JSON.stringify({ title, entries, theme, scheduledAt, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
      router.push(`/host/d/${id}/preview`);
    } catch (e) {
      setLockError((e as Error).message);
      setPreviewing(false);
    }
  };

  const lock = async () => {
    setLockStep("busy");
    setLockError(null);
    try {
      // Make sure the server locks exactly what is on screen.
      await hostFetch(id, "", { method: "PATCH", body: JSON.stringify({ title, entries, theme, scheduledAt, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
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
          <p className="muted">This browser doesn’t have the host link for this draw. Open the private link you saved when you created it.</p>
          <Link href={`/d/${id}`} className="btn btn-ghost">View public page</Link>
        </div>
      </Shell>
    );
  if (notFound)
    return (
      <Shell>
        <div className="empty">
          <h1>Draw not found</h1>
          <Link href="/host" className="btn btn-ghost">Your draws</Link>
        </div>
      </Shell>
    );
  if (!loaded) return <Shell><PageSpinner /></Shell>;

  return (
    <Shell
      theme={theme}
      right={
        <span className={`save save-${saveState}`}>
          {saveState === "saving" ? "Saving…" : saveState === "error" ? "Couldn’t save" : "Saved"}
        </span>
      }
    >
      <div className="crumbs">
        <Link href="/host">Your draws</Link>
        <span>/</span>
        <span>Draft</span>
      </div>

      <div className="editor">
        <div className="surface editor-preview">
          <TestSpin entries={entries} slices={slices} palette={t.palette} />
          <p className="fine">
            {slices.length
              ? `${entries.length} outcomes · ${slices.length} slices · test spins aren't saved or shown to anyone`
              : "Add names to see the wheel"}
          </p>
        </div>

        <div className="editor-side">
          <input
            className="title-input"
            value={title}
            maxLength={LIMITS.titleMax}
            placeholder="Name your draw"
            onChange={(e) => edit.title(e.target.value)}
            aria-label="Title"
          />

          <div>
            <div className="block-head">
              <h2>List</h2>
              <span className="fine">{slices.length} {slices.length === 1 ? "ticket" : "tickets"}</span>
            </div>
            <textarea
              className="input list-input"
              value={text}
              placeholder={EXAMPLE}
              spellCheck={false}
              rows={8}
              onChange={(e) => edit.text(e.target.value)}
              aria-label="One name per line"
            />
            <p className="fine" style={{ marginTop: 8 }}>One name per line. Give more chances with “Amalia, 13”, or by repeating a name.</p>
          </div>

          {entries.length > 0 && (
            <div>
              <div className="block-head">
                <h2>Outcomes</h2>
                <span className="fine">Add a picture or colour</span>
              </div>
              <ul className="card outcomes">
                {entries.map((e, i) => (
                  <Outcome
                    key={e.name}
                    entry={e}
                    chance={pct[i]}
                    color={entryColor(entries, i, t.palette)}
                    onChange={(next) => edit.entries(entries.map((x, j) => (j === i ? next : x)))}
                    onRemove={() => edit.entries(entries.filter((_, j) => j !== i))}
                  />
                ))}
              </ul>
            </div>
          )}

          <When value={scheduledAt} onChange={edit.schedule} />

          <Appearance theme={theme} onChange={edit.theme} />

          <LinkPreview id={id} title={title} saved={saveState === "saved"} stamp={JSON.stringify([title, entries, theme, scheduledAt])} />

          <div className="card lockbar">
            {errors.length > 0 && (
              <ul className="errors">
                {errors.slice(0, 4).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            {lockStep === "idle" && (
              <>
                <div className="row" style={{ gap: 10 }}>
                  <button className="btn btn-primary btn-lg" disabled={errors.length > 0} onClick={() => setLockStep("confirm")}>
                    Lock list and get link
                  </button>
                  <button className="btn btn-ghost btn-lg" onClick={openPreview} disabled={previewing}>
                    {previewing ? <><Spinner size={18} mono />Saving</> : "Preview page"}
                  </button>
                </div>
                <p className="fine">
                  {scheduledAt
                    ? "Locking freezes the list and the spin time for good. Then the public link opens, and the wheel spins by itself at that time."
                    : "Locking freezes the list for good. Then the public link opens and you can spin once."}
                </p>
              </>
            )}
            {lockStep === "confirm" && (
              <>
                <p style={{ margin: 0 }}>
                  Lock {entries.length} outcomes and {slices.length} tickets
                  {scheduledAt ? `, spinning ${formatWhen(scheduledAt)}` : ""}? This can’t be undone.
                </p>
                <div className="row">
                  <button className="btn btn-primary" onClick={lock}>Lock it</button>
                  <button className="btn btn-quiet" onClick={() => setLockStep("idle")}>Cancel</button>
                </div>
              </>
            )}
            {lockStep === "busy" && <Spinner label="Locking the list" />}
            {lockError && <p className="error">{lockError}</p>}
          </div>

          <HostLink id={id} />
        </div>
      </div>
    </Shell>
  );
}

function Outcome({
  entry, chance, color, onChange, onRemove,
}: {
  entry: Entry;
  chance: number;
  color: string;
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
      <button className="avatar-btn" onClick={() => file.current?.click()} title={entry.image ? "Change picture" : "Add a picture"}>
        <Avatar entry={entry} color={color} size={36} />
        <span className={`plus ${entry.image ? "" : "always"}`}>+</span>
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
          className="name-input"
          value={name}
          maxLength={LIMITS.nameMax}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          aria-label="Name"
        />
        <div className="outcome-sub">
          <span className="num">{chance.toFixed(chance < 10 ? 1 : 0)}%</span>
          <label className="color-dot" title="Slice colour" style={{ background: color }}>
            <input type="color" value={color.startsWith("#") ? color : "#999999"} onChange={(ev) => onChange({ ...entry, color: ev.target.value })} />
          </label>
          {entry.color && <button className="link" onClick={() => onChange({ ...entry, color: null })}>reset</button>}
          {entry.image && <button className="link" onClick={() => onChange({ ...entry, image: null })}>remove picture</button>}
        </div>
        {imgError && <div className="error">{imgError}</div>}
      </div>
      <div className="stepper" aria-label="Tickets">
        <button onClick={() => (entry.weight <= 1 ? onRemove() : onChange({ ...entry, weight: entry.weight - 1 }))} aria-label="One ticket less">
          −
        </button>
        <span className="num">{entry.weight}</span>
        <button disabled={entry.weight >= LIMITS.weightMax} onClick={() => onChange({ ...entry, weight: entry.weight + 1 })} aria-label="One ticket more">
          +
        </button>
      </div>
    </li>
  );
}

function Appearance({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const t = resolveTheme(theme);
  const [logoError, setLogoError] = useState<string | null>(null);
  return (
    <div>
      <div className="block-head">
        <h2>Appearance</h2>
      </div>
      <div>
        <div className="prop">
          <span>Colours</span>
          <div className="segmented" role="radiogroup">
            {(Object.keys(PALETTES) as PaletteName[]).map((p) => (
              <button key={p} className={t.palette === p ? "on" : ""} role="radio" aria-checked={t.palette === p} onClick={() => onChange({ palette: p })}>
                <span className="chips" aria-hidden>
                  {PALETTES[p].colors.slice(0, 3).map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
                {PALETTES[p].label}
              </button>
            ))}
          </div>
        </div>
        <div className="prop">
          <span>Accent</span>
          <div className="swatches">
            {ACCENT_PRESETS.map((c) => (
              <button key={c} className={`swatch ${t.accent === c ? "on" : ""}`} style={{ background: c }} onClick={() => onChange({ accent: c })} aria-label={`Accent ${c}`} />
            ))}
            <label className={`swatch swatch-custom ${ACCENT_PRESETS.includes(t.accent) ? "" : "on"}`} title="Custom colour">
              <input type="color" value={t.accent} onChange={(e) => onChange({ accent: e.target.value })} />
            </label>
          </div>
        </div>
        <div className="prop">
          <span>Logo</span>
          <div className="row">
            {t.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logo} alt="" className="logo-preview" />
            )}
            <label className="btn btn-ghost btn-sm">
              {t.logo ? "Replace" : "Upload"}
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
        </div>
        {logoError && <p className="error">{logoError}</p>}
      </div>
    </div>
  );
}

function HostLink({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const [sure, setSure] = useState(false);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <p className="fine">
        No account needed. Your private host link is how you get back to this draw, so keep it somewhere safe and don’t share it.
      </p>
      <div className="row">
        <button
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            await navigator.clipboard.writeText(hostLink(id, hostKeyFor(id)!));
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "Copied" : "Copy private host link"}
        </button>
        {sure ? (
          <>
            <button
              className="btn btn-danger btn-sm"
              onClick={async () => {
                await hostFetch(id, "", { method: "DELETE" });
                forgetHost(id);
                router.replace("/host");
              }}
            >
              Delete draft
            </button>
            <button className="btn btn-quiet btn-sm" onClick={() => setSure(false)}>Keep</button>
          </>
        ) : (
          <button className="btn btn-quiet btn-sm" onClick={() => setSure(true)}>Delete…</button>
        )}
      </div>
    </div>
  );
}

const formatWhen = (ms: number) =>
  new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

/** <input type="datetime-local"> works in local wall-clock time without a zone. */
function toLocalInput(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function When({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const suggest = () => {
    const d = new Date(Date.now() + 60 * 60_000);
    d.setMinutes(0, 0, 0);
    return d.getTime();
  };
  return (
    <div>
      <div className="block-head">
        <h2>Spin</h2>
      </div>
      <div className="segmented" role="radiogroup" style={{ marginBottom: value ? 12 : 0 }}>
        <button className={value === null ? "on" : ""} role="radio" aria-checked={value === null} onClick={() => onChange(null)}>
          When I press spin
        </button>
        <button className={value !== null ? "on" : ""} role="radio" aria-checked={value !== null} onClick={() => value === null && onChange(suggest())}>
          At a set time
        </button>
      </div>
      {value !== null && (
        <div className="stack" style={{ gap: 8 }}>
          <input
            type="datetime-local"
            className="input"
            value={toLocalInput(value)}
            onChange={(e) => {
              const ms = new Date(e.target.value).getTime();
              if (Number.isFinite(ms)) onChange(ms);
            }}
          />
          <p className="fine">
            {formatWhen(value)} ({zone}). The wheel spins by itself at this moment for everyone watching. Nobody can spin
            earlier or move the time after locking, not even you.
          </p>
        </div>
      )}
    </div>
  );
}

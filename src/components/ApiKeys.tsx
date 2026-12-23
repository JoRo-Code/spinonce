"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import { useUser } from "@/lib/hooks";
import { Time } from "./bits";
import { Shell } from "./DrawView";
import s from "./ApiKeys.module.css";

type KeyInfo = { id: string; name: string; prefix: string; createdAt: number | null; lastUsedAt: number | null };

async function api(path: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status}).`);
  return body;
}

const command = (url: string, key: string) =>
  `claude mcp add --transport http spinonce ${url} --header "Authorization: Bearer ${key}"`;

export function ApiKeys({ mcpUrl }: { mcpUrl: string }) {
  const router = useRouter();
  const { user, ready } = useUser();
  const [keys, setKeys] = useState<KeyInfo[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ name: string; key: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !user) router.replace("/login?next=/host/keys");
  }, [ready, user, router]);

  const load = useCallback(async () => {
    try {
      setKeys((await api("/api/keys")).keys);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // Fetch-on-mount once signed in; the state update happens after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user) load();
  }, [user, load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const k = await api("/api/keys", { method: "POST", body: JSON.stringify({ name }) });
      setFresh({ name: k.name, key: k.key });
      setName("");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (k: KeyInfo) => {
    if (!confirm(`Revoke “${k.name}”? Anything using it stops working immediately.`)) return;
    setError(null);
    try {
      await api(`/api/keys/${k.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1500);
    } catch {
      /* clipboard blocked: the text is selectable */
    }
  };

  return (
    <Shell>
      <div className="crumbs">
        <Link href="/host">← Your draws</Link>
      </div>
      <h1>API keys</h1>
      <p className="fine">
        Let an AI assistant create draws, fill in lists, lock and spin for you. Each key acts as you; keep it secret and revoke it if it
        leaks.
      </p>

      {fresh && (
        <section className="panel">
          <h2 className={s.h2}>Your new key “{fresh.name}”</h2>
          <p className="fine">Copy it now. For your safety we only store a fingerprint, so it can’t be shown again.</p>
          <code className={`${s.code} ${s.secret}`}>{fresh.key}</code>
          <div className="row">
            <button className="btn btn-primary" onClick={() => copy(fresh.key, "key")}>
              {copied === "key" ? "Copied" : "Copy key"}
            </button>
            <button className="btn btn-ghost" onClick={() => copy(command(mcpUrl, fresh.key), "cmd")}>
              {copied === "cmd" ? "Copied" : "Copy Claude Code command"}
            </button>
            <button className="link" onClick={() => setFresh(null)}>
              I’ve saved it
            </button>
          </div>
        </section>
      )}

      <section className="panel">
        <h2 className={s.h2}>Create a key</h2>
        <form className={s.form} onSubmit={create}>
          <input
            className="input"
            placeholder="Name, e.g. Claude on my laptop"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn btn-primary" disabled={!user || busy || !name.trim()}>
            {busy ? "Creating…" : "Create key"}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="panel">
        <h2 className={s.h2}>Active keys</h2>
        {keys === null ? (
          <p className="muted">Loading…</p>
        ) : keys.length === 0 ? (
          <p className="muted">No keys yet.</p>
        ) : (
          <ul className={s.keys}>
            {keys.map((k) => (
              <li key={k.id} className={s.key}>
                <div>
                  <div className={s.keyName}>{k.name}</div>
                  <div className="fine">
                    <span className="num">{k.prefix}…</span> · Created <Time ms={k.createdAt} /> · Last used <Time ms={k.lastUsedAt} />
                  </div>
                </div>
                <button className="btn btn-ghost" onClick={() => revoke(k)}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2 className={s.h2}>Connect your AI</h2>
        <p className="fine">SpinOnce speaks MCP (Streamable HTTP). Server URL:</p>
        <code className={s.code}>{mcpUrl}</code>
        <p className="fine">Claude Code:</p>
        <code className={s.code}>{command(mcpUrl, "<your-key>")}</code>
        <p className="fine">
          Other clients: add a remote HTTP MCP server with that URL and the header <span className="num">Authorization: Bearer &lt;your-key&gt;</span>.
          Then ask, for example: “Create a draw called Friday raffle with Anna ×3, Ben ×2 and Cleo, show me the link, and spin it when I say go.”
        </p>
      </section>
    </Shell>
  );
}

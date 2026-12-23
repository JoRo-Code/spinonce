"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db, toDraw } from "@/lib/firebase";
import { hostFetch, hostedDraws, rememberHost, type Hosted } from "@/lib/hostKeys";
import type { Draw } from "@/lib/draw";
import { StatusBadge } from "./bits";
import { Shell } from "./DrawView";

type Row = Hosted & { draw?: Draw | null };

/** Draws hosted from this browser. Locked/finished ones are public reads; drafts need the host key. */
export function Dashboard() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const list = hostedDraws();
    Promise.all(
      list.map(async (h): Promise<Row> => {
        try {
          const pub = toDraw(await getDoc(doc(db, "draws", h.id)));
          if (pub) return { ...h, draw: pub };
        } catch {
          /* draft: not publicly readable */
        }
        try {
          return { ...h, draw: (await hostFetch(h.id, "")) as Draw };
        } catch {
          return { ...h, draw: null };
        }
      }),
    ).then(setRows);
  }, []);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/draws", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not create a draw.");
      rememberHost(body.id, body.hostKey);
      router.push(`/host/d/${body.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="dash-head">
        <h1>Your draws</h1>
        <button className="btn btn-primary" onClick={create} disabled={busy}>
          {busy ? "Creating…" : "New draw"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="empty">
          <p className="muted">No draws in this browser yet. Create one, paste your list, lock it, spin it. No account needed.</p>
        </div>
      ) : (
        <ul className="draw-list">
          {rows.map(({ id, draw, title }) => (
            <li key={id}>
              <Link href={!draw || draw.status === "draft" ? `/host/d/${id}` : `/d/${id}`} className="draw-row">
                <div>
                  <div className="draw-title">{draw?.title || title || "Untitled draw"}</div>
                  <div className="fine">
                    {draw ? `${draw.entries.length} outcomes` : "Not found"}
                    {draw?.status === "spun" && ` · Winner ${draw.result?.name}`}
                  </div>
                </div>
                {draw && <StatusBadge status={draw.status} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="fine center" style={{ marginTop: 28 }}>
        This list lives in this browser. To manage a draw elsewhere, open its private host link there.
      </p>
    </Shell>
  );
}

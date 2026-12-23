"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { customAlphabet } from "nanoid";
import { auth, db, toDraw } from "@/lib/firebase";
import { useUser } from "@/lib/hooks";
import type { Draw } from "@/lib/draw";
import { StatusBadge, Time } from "./bits";
import { Shell } from "./DrawView";

// No look-alike characters, so links survive being read aloud or retyped.
const newId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 10);

export function Dashboard() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [draws, setDraws] = useState<Draw[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/login?next=/host");
  }, [ready, user, router]);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(query(collection(db, "draws"), where("ownerId", "==", user.uid)), (snap) =>
      setDraws(
        snap.docs
          .map((d) => toDraw(d)!)
          .sort((a, b) => (b.createdAt ?? Infinity) - (a.createdAt ?? Infinity)),
      ),
    );
  }, [user]);

  const create = async () => {
    if (!user) return;
    setBusy(true);
    const id = newId();
    await setDoc(doc(db, "draws", id), {
      ownerId: user.uid,
      title: "",
      entries: [],
      status: "draft",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    router.push(`/host/d/${id}`);
  };

  return (
    <Shell
      right={
        user && (
          <button className="link" onClick={() => signOut(auth)}>
            Sign out
          </button>
        )
      }
    >
      <div className="dash-head">
        <h1>Your draws</h1>
        <button className="btn btn-primary" onClick={create} disabled={!user || busy}>
          New draw
        </button>
      </div>
      {draws === null ? (
        <p className="muted">Loading…</p>
      ) : draws.length === 0 ? (
        <div className="empty">
          <p className="muted">No draws yet. Create one, paste your list, lock it, spin it.</p>
        </div>
      ) : (
        <ul className="draw-list">
          {draws.map((d) => (
            <li key={d.id}>
              <Link href={d.status === "draft" ? `/host/d/${d.id}` : `/d/${d.id}`} className="draw-row">
                <div>
                  <div className="draw-title">{d.title || "Untitled draw"}</div>
                  <div className="fine">
                    {d.entries.length} outcomes ·{" "}
                    {d.status === "spun" ? (
                      <>Winner {d.result?.name}</>
                    ) : (
                      <>
                        Created <Time ms={d.createdAt} />
                      </>
                    )}
                  </div>
                </div>
                <StatusBadge status={d.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="fine center pad"><Link href="/host/keys">Connect an AI assistant (API keys) →</Link></p>
    </Shell>
  );
}

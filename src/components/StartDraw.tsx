"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rememberHost } from "@/lib/hostKeys";
import { Spinner } from "./Spinner";

/** Creates a draft and opens it in the editor, so "Start a draw" really starts one. */
export function useStartDraw() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async (draft: { title?: string; entries?: unknown } = {}) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/draws", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not create a draw.");
      rememberHost(body.id, body.hostKey);
      router.push(`/host/d/${body.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return { start, busy, error };
}

export function StartDraw({ className = "btn btn-primary", label = "Start a draw" }: { className?: string; label?: string }) {
  const { start, busy, error } = useStartDraw();
  return (
    <>
      <button className={className} onClick={() => start()} disabled={busy}>
        {busy ? <><Spinner size={16} mono />Creating</> : label}
      </button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import { hostFetchRaw } from "@/lib/hostKeys";
import { fileToCover } from "@/lib/image";
import { Spinner } from "./Spinner";

/**
 * Shows the exact image LinkedIn, Slack and iMessage will show for this draw
 * (rendered by the same code as the public share image), and lets the host
 * add a cover photo to it.
 */
export function LinkPreview({ id, title, saved, stamp }: { id: string; title: string; saved: boolean; stamp: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  const [hasCover, setHasCover] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");

  // Re-render the card shortly after each saved change.
  useEffect(() => {
    if (!saved) return;
    let url: string | null = null;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const res = await hostFetchRaw(id, "/preview");
        url = URL.createObjectURL(await res.blob());
        if (live) setSrc((old) => (old && URL.revokeObjectURL(old), url));
      } catch {
        /* keep the last image */
      }
    }, 700);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [id, saved, stamp, rev]);

  useEffect(() => {
    hostFetchRaw(id, "")
      .then((r) => r.json())
      .then((d) => setHasCover(!!d.cover))
      .catch(() => setHasCover(false));
  }, [id]);

  const fromLink = async () => {
    if (!link.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await hostFetchRaw(id, "/cover", { method: "PUT", body: JSON.stringify({ url: link.trim() }), headers: { "content-type": "application/json" } });
      setLink("");
      setHasCover(true);
      setRev((r) => r + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const blob = await fileToCover(file);
      await hostFetchRaw(id, "/cover", { method: "PUT", body: blob, headers: { "content-type": "image/jpeg" } });
      setHasCover(true);
      setRev((r) => r + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await hostFetchRaw(id, "/cover", { method: "DELETE" });
      setHasCover(false);
      setRev((r) => r + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="block-head">
        <h2>Link preview</h2>
        <span className="fine">What LinkedIn and chats show</span>
      </div>
      <div className="share-card">
        <div className="share-img">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="Share image for this draw" />
          ) : (
            <Spinner size={36} label="Drawing the preview" />
          )}
        </div>
        <div className="share-meta">
          <strong>{title || "Untitled draw"} — Live draw</strong>
          <span>spinonce.app</span>
        </div>
      </div>
      <div className="row" style={{ marginTop: 12, gap: 10 }}>
        <label className={`btn btn-ghost btn-sm ${busy ? "disabled" : ""}`}>
          {busy ? <><Spinner size={16} mono />Working</> : hasCover ? "Upload another photo" : "Upload a cover photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </label>
        {hasCover && !busy && (
          <button className="link" onClick={remove}>Remove photo</button>
        )}
      </div>
      <form
        className="cover-link"
        onSubmit={(e) => {
          e.preventDefault();
          fromLink();
        }}
      >
        <input
          className="input"
          type="url"
          inputMode="url"
          placeholder="…or paste a link to a picture"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          disabled={busy}
          aria-label="Link to a cover picture"
        />
        <button className="btn btn-ghost btn-sm" type="submit" disabled={busy || !link.trim()}>Use</button>
      </form>
      <p className="fine" style={{ marginTop: 8 }}>
        Optional. A photo of the prize or the event. It replaces the wheel in the link preview, and sits softly behind the wheel on the draw page. We keep our own copy, so it won’t change if the original does. It’s public once you lock the draw.
      </p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

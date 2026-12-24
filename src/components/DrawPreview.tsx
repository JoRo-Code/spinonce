"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buildSlices, type Draw } from "@/lib/draw";
import { hostFetch, hostKeyFor } from "@/lib/hostKeys";
import { DrawView } from "./DrawView";
import { Shell } from "./Shell";
import { PageSpinner } from "./Spinner";

/** The public page for a draft, as viewers will see it once it's locked. Host only. */
export function DrawPreview({ id }: { id: string }) {
  const router = useRouter();
  const [draw, setDraw] = useState<Draw | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hostKeyFor(id)) {
      Promise.resolve().then(() => setError("Open this from the browser you’re editing the draw in."));
      return;
    }
    hostFetch(id, "")
      .then((d: Draw) => {
        if (d.status !== "draft") return router.replace(`/d/${id}`);
        // Show it the way it will look right after locking.
        setDraw({ ...d, status: "locked", slices: buildSlices(d.entries), lockedAt: null, hash: undefined });
      })
      .catch((e) => setError((e as Error).message));
  }, [id, router]);

  if (error) return <Shell><p className="muted center pad">{error}</p></Shell>;
  if (!draw) return <Shell><PageSpinner /></Shell>;
  return (
    <>
      <div className="preview-bar" role="status">
        <span>
          <strong>Preview.</strong> Only you can see this. Nothing is locked or shared yet.
        </span>
        <Link href={`/host/d/${id}`} className="btn btn-sm btn-primary">Back to editing</Link>
      </div>
      <DrawView id={id} preview={draw} />
    </>
  );
}

import { actionErrorResponse, spinDraw } from "@/lib/actions";

/**
 * Triggered by any open viewer when a scheduled draw's time arrives. No key
 * needed: the server only spins if the draw is scheduled and the time has
 * come, and the transaction guarantees it happens once.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/draws/[id]/auto-spin">) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{6,40}$/.test(id)) return Response.json({ error: "Draw not found." }, { status: 404 });
  try {
    const r = await spinDraw(id, "scheduled");
    return Response.json({ ok: true, startsInMs: r.leadMs });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

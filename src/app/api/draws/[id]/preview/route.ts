import { actionErrorResponse, requireHost } from "@/lib/actions";
import { getDrawAdmin } from "@/lib/admin";
import { drawCard } from "@/lib/ogCard";

/** The share card for a draft, as it will look once locked. Host only, never cached. */
export async function GET(req: Request, ctx: RouteContext<"/api/draws/[id]/preview">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    const draw = await getDrawAdmin(id);
    if (!draw) return Response.json({ error: "Draw not found." }, { status: 404 });
    const img = await drawCard(draw, { asLocked: true });
    return new Response(img.body, { headers: { "content-type": "image/png", "cache-control": "private, no-store" } });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

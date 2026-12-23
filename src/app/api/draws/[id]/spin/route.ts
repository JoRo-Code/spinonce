import { requireUid } from "@/lib/admin";
import { actionErrorResponse, spinDraw } from "@/lib/actions";

export async function POST(req: Request, ctx: RouteContext<"/api/draws/[id]/spin">) {
  const { id } = await ctx.params;
  const uid = await requireUid(req);
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    return Response.json(await spinDraw(id, uid));
  } catch (e) {
    return actionErrorResponse(e);
  }
}

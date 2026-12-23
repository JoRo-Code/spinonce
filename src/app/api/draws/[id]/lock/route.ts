import { requireUid } from "@/lib/admin";
import { actionErrorResponse, lockDraw } from "@/lib/actions";

export async function POST(req: Request, ctx: RouteContext<"/api/draws/[id]/lock">) {
  const { id } = await ctx.params;
  const uid = await requireUid(req);
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    return Response.json(await lockDraw(id, uid));
  } catch (e) {
    return actionErrorResponse(e);
  }
}

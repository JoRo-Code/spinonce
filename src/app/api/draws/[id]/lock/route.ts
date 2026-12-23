import { actionErrorResponse, lockDraw, requireHost } from "@/lib/actions";

export async function POST(req: Request, ctx: RouteContext<"/api/draws/[id]/lock">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    return Response.json(await lockDraw(id));
  } catch (e) {
    return actionErrorResponse(e);
  }
}

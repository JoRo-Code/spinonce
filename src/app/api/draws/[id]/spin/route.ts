import { actionErrorResponse, spinDraw, requireHost } from "@/lib/actions";

export async function POST(req: Request, ctx: RouteContext<"/api/draws/[id]/spin">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    return Response.json(await spinDraw(id));
  } catch (e) {
    return actionErrorResponse(e);
  }
}

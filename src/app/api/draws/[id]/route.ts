import { actionErrorResponse, deleteDraft, requireHost, updateDraft } from "@/lib/actions";
import { getDrawAdmin } from "@/lib/admin";
import { removeCoverFile } from "@/lib/cover";

/** Host-only read: the only way to see a draft. */
export async function GET(req: Request, ctx: RouteContext<"/api/draws/[id]">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    const draw = await getDrawAdmin(id);
    if (!draw) return Response.json({ error: "Draw not found." }, { status: 404 });
    return Response.json(draw);
  } catch (e) {
    return actionErrorResponse(e);
  }
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/draws/[id]">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    const body = await req.json();
    await updateDraft(id, { title: body.title, entries: body.entries, theme: body.theme, scheduledAt: body.scheduledAt, timeZone: body.timeZone });
    return Response.json({ ok: true });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/draws/[id]">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    const cover = await deleteDraft(id);
    await removeCoverFile(cover);
    return Response.json({ ok: true });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

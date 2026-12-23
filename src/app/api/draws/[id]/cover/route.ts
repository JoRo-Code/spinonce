import { ActionError, actionErrorResponse, requireHost, setCover } from "@/lib/actions";
import { hit } from "@/lib/limits";
import { coverFromUrl, removeCoverFile, storeCoverFile } from "@/lib/cover";

/** Set a draft's cover photo: raw image bytes in the body, or JSON {"url": "https://…"} to copy one from a link. Host only. */
export async function PUT(req: Request, ctx: RouteContext<"/api/draws/[id]/cover">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    await hit(`cover:${id}`, 30, 60 * 60_000);
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
    let url: string;
    try {
      url =
        type === "application/json"
          ? await coverFromUrl(id, String((await req.json().catch(() => ({})))?.url ?? ""))
          : await storeCoverFile(id, await req.arrayBuffer(), type);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status) throw new ActionError(status, (e as Error).message);
      throw e;
    }
    let prev: string | null;
    try {
      prev = await setCover(id, url);
    } catch (e) {
      await removeCoverFile(url);
      throw e;
    }
    await removeCoverFile(prev);
    return Response.json({ cover: url });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/draws/[id]/cover">) {
  const { id } = await ctx.params;
  try {
    await requireHost(req, id);
    await removeCoverFile(await setCover(id, null));
    return Response.json({ cover: null });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

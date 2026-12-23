import { requireUid } from "@/lib/admin";
import { revokeKey } from "@/lib/apiKeysServer";
import { errorResponse } from "@/lib/apiResponses";

/** Revokes one of the signed-in host's keys. Takes effect on the next MCP request. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/keys/[id]">) {
  const { id } = await ctx.params;
  const uid = await requireUid(req);
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    await revokeKey(uid, id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}

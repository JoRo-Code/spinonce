import { requireUid } from "@/lib/admin";
import { createKey, listKeys } from "@/lib/apiKeysServer";
import { errorResponse } from "@/lib/apiResponses";

const noStore = { "Cache-Control": "no-store" };

/** The signed-in host's active API keys (never the keys themselves). */
export async function GET(req: Request) {
  const uid = await requireUid(req);
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    return Response.json({ keys: await listKeys(uid) }, { headers: noStore });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Creates a key. The response holds the full key; it is not retrievable later. */
export async function POST(req: Request) {
  const uid = await requireUid(req);
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null);
  try {
    return Response.json(await createKey(uid, body?.name), { status: 201, headers: noStore });
  } catch (e) {
    return errorResponse(e);
  }
}

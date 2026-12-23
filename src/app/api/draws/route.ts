import { actionErrorResponse, clientIp, createDraw } from "@/lib/actions";
import { hit } from "@/lib/limits";

/** Create a draft. No account: the response carries the host key, shown once. */
export async function POST(req: Request) {
  try {
    await hit(`create:${clientIp(req)}`, 20, 60 * 60_000);
    const body = await req.json().catch(() => ({}));
    return Response.json(await createDraw(body), { status: 201 });
  } catch (e) {
    return actionErrorResponse(e);
  }
}

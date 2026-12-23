import "server-only";
import { actionErrorResponse } from "./actions";
import { RateLimitError } from "./rateLimit";

/** JSON error response for route handlers; adds 429 + Retry-After for rate limits. */
export function errorResponse(e: unknown) {
  if (e instanceof RateLimitError)
    return Response.json({ error: e.message, retryAfter: e.retryAfterSec }, {
      status: 429,
      headers: { "Retry-After": String(e.retryAfterSec) },
    });
  return actionErrorResponse(e);
}

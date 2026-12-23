import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { bearerToken } from "@/lib/apiKey";
import { resolveKey } from "@/lib/apiKeysServer";
import { createMcpServer } from "@/lib/mcp/server";
import { RateLimitError } from "@/lib/rateLimit";
import { consume } from "@/lib/rateLimitServer";
import { SITE_URL } from "@/lib/site";

// MCP over Streamable HTTP, stateless: every POST gets a fresh server bound to
// the API key's owner, answers with plain JSON, and is done. No sessions, no
// server-initiated SSE stream (GET/DELETE → 405).

const jsonRpcError = (status: number, code: number, message: string, headers?: HeadersInit) =>
  Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers });

export async function POST(req: Request) {
  const key = await resolveKey(bearerToken(req.headers.get("authorization"))).catch((e) => {
    console.error("resolveKey failed", e);
    return undefined;
  });
  if (key === undefined) return jsonRpcError(500, -32603, "Internal error.");
  if (!key)
    return jsonRpcError(401, -32001, `Missing or invalid API key. Create one at ${SITE_URL}/host/keys and send it as "Authorization: Bearer <key>".`, {
      "WWW-Authenticate": 'Bearer realm="spinonce", error="invalid_token"',
    });

  try {
    await consume(["mcpPerKey", key.keyId], ["mcpPerOwner", key.ownerId]);
  } catch (e) {
    if (e instanceof RateLimitError)
      return jsonRpcError(429, -32000, e.message, { "Retry-After": String(e.retryAfterSec) });
    console.error("rate limit check failed", e);
    return jsonRpcError(500, -32603, "Internal error.");
  }

  const server = createMcpServer(key.ownerId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } catch (e) {
    console.error("MCP request failed", e);
    return jsonRpcError(500, -32603, "Internal error.");
  } finally {
    // With JSON responses the reply is complete once handleRequest resolves.
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

const notAllowed = () => jsonRpcError(405, -32000, "Method not allowed. This MCP server is stateless: use POST.", { Allow: "POST" });
export const GET = notAllowed;
export const DELETE = notAllowed;

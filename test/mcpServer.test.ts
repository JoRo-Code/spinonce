// Protocol-level check of the MCP server with the Firestore-backed parts mocked.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/actions", () => ({
  ActionError: class ActionError extends Error {
    constructor(public status: number, message: string) {
      super(message);
    }
  },
}));
vi.mock("../src/lib/mcp/draws", async () => {
  const { ActionError } = await import("../src/lib/actions");
  const { RateLimitError } = await import("../src/lib/rateLimit");
  return {
    createDraw: vi.fn(async (uid: string, a: { title: string }) => ({ id: "abcdef2345", title: a.title, uid })),
    updateDraw: vi.fn(),
    getDraw: vi.fn(async () => {
      throw new ActionError(404, "Draw not found.");
    }),
    listDraws: vi.fn(),
    lockDrawRated: vi.fn(),
    spinDrawRated: vi.fn(async () => {
      throw new RateLimitError("drawSpin", 60);
    }),
  };
});

const { WebStandardStreamableHTTPServerTransport } = await import("@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js");
const { createMcpServer } = await import("../src/lib/mcp/server");

async function call(body: unknown) {
  const server = createMcpServer("uid-1");
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const res = await transport.handleRequest(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify(body),
    }),
  );
  const json = res.status === 202 ? null : await res.json();
  await transport.close();
  await server.close();
  return { status: res.status, json };
}

describe("MCP server", () => {
  it("initializes statelessly", async () => {
    const { status, json } = await call({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } },
    });
    expect(status).toBe(200);
    expect(json.result.serverInfo.name).toBe("spinonce");
    expect(json.result.capabilities.tools).toBeTruthy();
  });
  it("accepts notifications/initialized", async () => {
    expect((await call({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
  });
  it("lists the six tools with schemas", async () => {
    const { json } = await call({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const names = json.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual(["create_draw", "get_draw", "list_draws", "lock_draw", "spin_draw", "update_draw"]);
    const create = json.result.tools.find((t: { name: string }) => t.name === "create_draw");
    expect(create.inputSchema.required).toEqual(["title"]);
    expect(create.inputSchema.properties.entries.maxItems).toBe(40);
  });
  it("calls a tool as the key owner", async () => {
    const { json } = await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "create_draw", arguments: { title: "Raffle" } } });
    expect(json.result.isError).toBeFalsy();
    expect(JSON.parse(json.result.content[0].text)).toMatchObject({ id: "abcdef2345", title: "Raffle", uid: "uid-1" });
  });
  it("returns domain and rate-limit errors as tool errors", async () => {
    const a = await call({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_draw", arguments: { id: "abcdef2345" } } });
    expect(a.json.result).toMatchObject({ isError: true, content: [{ type: "text", text: "Draw not found." }] });
    const b = await call({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "spin_draw", arguments: { id: "abcdef2345" } } });
    expect(b.json.result.isError).toBe(true);
    expect(b.json.result.content[0].text).toContain("10 spins per hour");
  });
  it("rejects invalid input", async () => {
    const { json } = await call({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "get_draw", arguments: { id: "../x" } } });
    expect(json.result?.isError ?? !!json.error).toBe(true);
  });
  it("answers ping", async () => {
    const { json } = await call({ jsonrpc: "2.0", id: 7, method: "ping" });
    expect(json.result).toEqual({});
  });
});

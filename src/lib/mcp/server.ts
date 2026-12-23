import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { ActionError } from "../actions";
import { LEAD_MS, LIMITS, SPIN_MS } from "../draw";
import { RateLimitError } from "../rateLimit";
import { SITE_NAME } from "../site";
import { createDraw, getDraw, listDraws, lockDrawRated, spinDrawRated, updateDraw } from "./draws";

const id = z.string().regex(/^[A-Za-z0-9_-]{6,40}$/, "Not a draw id.").describe("Draw id, e.g. \"k3m9x2pq7a\" (the last part of the draw's URL).");
const title = z.string().max(LIMITS.titleMax).describe(`Draw title shown above the wheel (max ${LIMITS.titleMax} characters).`);
const list = z
  .string()
  .max(250_000)
  .describe(
    "Plain list, one line per ticket. A name on 3 lines gets weight 3 (3 slices, 3× the chance). Names match case-insensitively; blank lines are ignored. Replaces the whole entry list.",
  );
const entries = z
  .array(
    z.object({
      name: z.string().min(1).max(LIMITS.nameMax).describe(`Outcome name (max ${LIMITS.nameMax} characters, unique).`),
      weight: z.number().int().min(LIMITS.weightMin).max(LIMITS.weightMax).describe(`Tickets for this outcome, ${LIMITS.weightMin}–${LIMITS.weightMax}.`),
    }),
  )
  .max(LIMITS.entriesMax)
  .describe(`Explicit outcomes with weights (max ${LIMITS.entriesMax}). Alternative to \`list\`; replaces the whole entry list.`);

const ok = (data: unknown): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });

/** Runs a tool body; domain and rate-limit errors become tool errors the model can read and act on. */
async function run(fn: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof ActionError || e instanceof RateLimitError)
      return { isError: true, content: [{ type: "text", text: e.message }] };
    console.error("MCP tool failed", e);
    return { isError: true, content: [{ type: "text", text: "Something went wrong on the server. Try again shortly." }] };
  }
}

const INSTRUCTIONS = `${SITE_NAME} runs live, weighted, one-time prize wheels.
Lifecycle: create_draw (draft) → update_draw while it is a draft → lock_draw (freezes the list and publishes a SHA-256 of it; irreversible) → spin_draw (picks the winner once with a server CSPRNG; irreversible).
Share the public URL before spinning so people can watch live. Each outcome wins with probability weight / total tickets. A draw needs ${LIMITS.entriesMin}–${LIMITS.entriesMax} outcomes and a title before it can be locked.
Lock and spin only when the host has clearly asked for it.`;

/** A fresh MCP server bound to one authenticated host. Created per request (stateless). */
export function createMcpServer(uid: string): McpServer {
  const server = new McpServer({ name: SITE_NAME.toLowerCase(), version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "create_draw",
    {
      title: "Create draw",
      description:
        "Create a new draft draw owned by you. Optionally fill it right away with `list` (one line per ticket; duplicates = weight) or `entries`. Returns its id, the host edit URL and the public URL. Drafts are private until locked.",
      inputSchema: { title: title.min(1), list: list.optional(), entries: entries.optional() },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) => run(() => createDraw(uid, args)),
  );

  server.registerTool(
    "update_draw",
    {
      title: "Update draft draw",
      description:
        "Change the title and/or replace the outcome list of one of your draft draws. Only works before the draw is locked. Pictures added in the web editor are kept for outcomes whose names stay the same. Returns the new entries with their chances.",
      inputSchema: { id, title: title.optional(), list: list.optional(), entries: entries.optional() },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id, ...rest }) => run(() => updateDraw(uid, id, rest)),
  );

  server.registerTool(
    "get_draw",
    {
      title: "Get draw",
      description:
        "Get a draw: status (draft / locked / spun), outcomes with weights and win chances, the published hash once locked, and the winner once spun. You can see your own drafts; other people's draws only once they are locked.",
      inputSchema: { id },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ id }) => run(() => getDraw(uid, id)),
  );

  server.registerTool(
    "list_draws",
    {
      title: "List my draws",
      description: "List your draws, newest first (up to 50), optionally filtered by status.",
      inputSchema: { status: z.enum(["draft", "locked", "spun"]).optional().describe("Only draws with this status.") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ status }) => run(() => listDraws(uid, status)),
  );

  server.registerTool(
    "lock_draw",
    {
      title: "Lock draw",
      description:
        "Lock one of your drafts: freezes the outcome list, fixes the slice order and publishes a SHA-256 hash so anyone can verify the list was not changed. IRREVERSIBLE: the list can never be edited again. Needs a title and 2–40 outcomes.",
      inputSchema: { id },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    ({ id }) => run(() => lockDrawRated(uid, id)),
  );

  server.registerTool(
    "spin_draw",
    {
      title: "Spin the wheel",
      description: `Spin one of your locked draws. The winner is drawn once on the server with a cryptographic RNG and returned immediately. IRREVERSIBLE: a draw can be spun only once. Viewers on the public page see the wheel spin live; it stops on the winner about ${Math.round((LEAD_MS + SPIN_MS) / 1000)} seconds after this call.`,
      inputSchema: { id },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    },
    ({ id }) => run(() => spinDrawRated(uid, id)),
  );

  return server;
}

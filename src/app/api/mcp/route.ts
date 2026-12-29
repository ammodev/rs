import { createHash, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { db } from "@/lib/db";
import { baueMcp } from "@/lib/mcp";

const sha = (s: string) => createHash("sha256").update(s).digest();

async function bearbeite(req: Request): Promise<Response> {
  const token = process.env.MCP_TOKEN;
  if (!token) return Response.json({ fehler: "Der MCP ist abgeschaltet, weil MCP_TOKEN fehlt." }, { status: 503 });
  const gesendet = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!timingSafeEqual(sha(gesendet), sha(token)))
    return Response.json({ fehler: "Token fehlt oder ist falsch." }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await baueMcp(db()).connect(transport);
  return transport.handleRequest(req);
}

export const POST = bearbeite;
// Ohne Sitzungen gibt es keinen Ereignisstrom und nichts zu beenden
export const GET = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const DELETE = GET;

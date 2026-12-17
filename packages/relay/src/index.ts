import { PROTOCOL_VERSION } from "@remote-code/protocol";
import { z } from "zod";
import { Room, roleSchema, type RelayEnv } from "./room.js";

export { Room, type RelayEnv };
export const RELAY_PROTOCOL_VERSION = PROTOCOL_VERSION;

/**
 * Pairing token must contain at least 256 bits of entropy
 * (43+ base64url characters or 64+ hex characters).
 */
export const tokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43,128}$/, "Token must have at least 256 bits");

export const wsQuerySchema = z.object({
  token: tokenSchema,
  role: roleSchema,
});

const worker: ExportedHandler<RelayEnv> = {
  async fetch(request: Request, env: RelayEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json({ ok: true, v: PROTOCOL_VERSION });
    }

    if (url.pathname !== "/ws") {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response("Not Found", { status: 404 });
    }

    if (request.method !== "GET") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const parsed = wsQuerySchema.safeParse({
      token: url.searchParams.get("token"),
      role: url.searchParams.get("role"),
    });

    if (!parsed.success) {
      return new Response("Invalid token or role", { status: 400 });
    }

    const roomId = env.ROOMS.idFromName(parsed.data.token);
    const stub = env.ROOMS.get(roomId);
    return stub.fetch(request);
  },
};

export default worker;

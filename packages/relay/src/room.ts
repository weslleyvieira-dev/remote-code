import { z } from "zod";

export const MAX_CLIENTS_PER_ROOM = 5;
export const MAX_IDES_PER_ROOM = 1;
export const HEARTBEAT_PING = "ping";
export const HEARTBEAT_PONG = "pong";

export const roleSchema = z.enum(["ide", "client"]);
export type RoomRole = z.infer<typeof roleSchema>;

export interface RelayEnv {
  ROOMS: DurableObjectNamespace;
}

/**
 * Durable Object representing a single pairing room.
 * Uses the WebSocket Hibernation API to route opaque E2E-encrypted payloads
 * between one IDE connection and up to MAX_CLIENTS_PER_ROOM client connections.
 */
export class Room implements DurableObject {
  constructor(private readonly state: DurableObjectState) {
    if (
      typeof WebSocketRequestResponsePair !== "undefined" &&
      typeof this.state.setWebSocketAutoResponse === "function"
    ) {
      this.state.setWebSocketAutoResponse(
        new WebSocketRequestResponsePair(HEARTBEAT_PING, HEARTBEAT_PONG)
      );
    }
  }

  fetch(request: Request): Response {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const url = new URL(request.url);
    const parsedRole = roleSchema.safeParse(url.searchParams.get("role"));
    if (!parsedRole.success) {
      return new Response("Invalid role; expected 'ide' or 'client'", {
        status: 400,
      });
    }

    const role = parsedRole.data;
    const existing = this.state.getWebSockets(role);

    if (role === "ide" && existing.length >= MAX_IDES_PER_ROOM) {
      return new Response("IDE already connected to this room", {
        status: 409,
      });
    }

    if (role === "client" && existing.length >= MAX_CLIENTS_PER_ROOM) {
      return new Response("Room client limit reached", { status: 429 });
    }

    const pair = new WebSocketPair();
    const clientSocket = pair[0];
    const serverSocket = pair[1];

    this.state.acceptWebSocket(serverSocket, [role]);

    return new Response(null, {
      status: 101,
      webSocket: clientSocket,
    });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message === "string" && message === HEARTBEAT_PING) {
      try {
        ws.send(HEARTBEAT_PONG);
      } catch {
        this.safeClose(ws, 1011, "Heartbeat response failed");
      }
      return;
    }

    const tags = this.state.getTags(ws);
    const senderRole = tags[0];
    if (senderRole !== "ide" && senderRole !== "client") {
      this.safeClose(ws, 1008, "Unknown socket role");
      return;
    }

    const targetRole: RoomRole = senderRole === "ide" ? "client" : "ide";
    const targets = this.state.getWebSockets(targetRole);

    for (const target of targets) {
      try {
        target.send(message);
      } catch {
        this.safeClose(target, 1011, "Delivery failed");
      }
    }
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    this.safeClose(ws, code, reason);
  }

  webSocketError(ws: WebSocket): void {
    this.safeClose(ws, 1011, "WebSocket error");
  }

  private safeClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // Socket may already be closed; ignore cleanup errors.
    }
  }
}

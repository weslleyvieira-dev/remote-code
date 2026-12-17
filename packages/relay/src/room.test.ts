import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { type RelayEnv } from "./index.js";
import {
  HEARTBEAT_PING,
  HEARTBEAT_PONG,
  IDLE_TIMEOUT_MS,
  MAX_CLIENTS_PER_ROOM,
  MAX_MESSAGE_BYTES,
  RATE_LIMIT_MAX_MESSAGES,
  RATE_LIMIT_WINDOW_MS,
  Room,
} from "./room.js";

const VALID_TOKEN = "a".repeat(43);

class FakeWebSocket {
  sent: Array<string | ArrayBuffer> = [];
  closedWith: { code: number; reason: string } | null = null;
  pair: FakeWebSocket | null = null;

  send(data: string | ArrayBuffer): void {
    this.sent.push(data);
  }

  close(code = 1000, reason = ""): void {
    this.closedWith = { code, reason };
  }
}

class FakeDurableObjectState {
  private sockets: Array<{ ws: FakeWebSocket; tags: string[] }> = [];
  scheduledAlarm: number | null = null;
  deletedAll = false;

  readonly storage = {
    setAlarm: (scheduledTime: number | Date): Promise<void> => {
      this.scheduledAlarm = scheduledTime instanceof Date ? scheduledTime.getTime() : scheduledTime;
      return Promise.resolve();
    },
    deleteAll: (): Promise<void> => {
      this.deletedAll = true;
      return Promise.resolve();
    },
  };

  acceptWebSocket(ws: WebSocket, tags: string[] = []): void {
    this.sockets.push({ ws: ws as unknown as FakeWebSocket, tags });
  }

  getWebSockets(tag?: string): WebSocket[] {
    if (!tag) {
      return this.sockets.map((entry) => entry.ws as unknown as WebSocket);
    }
    return this.sockets
      .filter((entry) => entry.tags.includes(tag))
      .map((entry) => entry.ws as unknown as WebSocket);
  }

  getTags(ws: WebSocket): string[] {
    const found = this.sockets.find((entry) => (entry.ws as unknown as WebSocket) === ws);
    return found ? found.tags : [];
  }
}

function makeWsRequest(url: string, upgrade = true): Request {
  const headers = new Headers();
  if (upgrade) {
    headers.set("Upgrade", "websocket");
  }
  return new Request(url, { method: "GET", headers });
}

type WorkerRequest = Parameters<NonNullable<typeof worker.fetch>>[0];

async function callWorker(request: Request, env: RelayEnv): Promise<Response | undefined> {
  return worker.fetch?.(request as unknown as WorkerRequest, env, {} as ExecutionContext);
}

describe("Relay Worker", () => {
  const mockEnv: RelayEnv = {
    ROOMS: {
      idFromName(name: string): DurableObjectId {
        return { toString: () => name } as unknown as DurableObjectId;
      },
      get(): DurableObjectStub {
        return {
          fetch: () => Promise.resolve(new Response("routed", { status: 200 })),
        } as unknown as DurableObjectStub;
      },
    } as unknown as DurableObjectNamespace,
  };

  it("responds to /health", async () => {
    const res = await callWorker(new Request("https://relay.example/health"), mockEnv);
    expect(res?.status).toBe(200);
    expect(await res?.json()).toEqual({ ok: true, v: 1 });
  });

  it("returns 404 for unknown paths without ASSETS and delegates to ASSETS when present", async () => {
    const notFound = await callWorker(new Request("https://relay.example/other"), mockEnv);
    expect(notFound?.status).toBe(404);

    const envWithAssets: RelayEnv = {
      ...mockEnv,
      ASSETS: {
        fetch: (req: Request) =>
          Promise.resolve(new Response(`asset:${new URL(req.url).pathname}`, { status: 200 })),
      } as unknown as Fetcher,
    };

    const pwaRoot = await callWorker(new Request("https://relay.example/"), envWithAssets);
    expect(pwaRoot?.status).toBe(200);
    expect(await pwaRoot?.text()).toBe("asset:/");

    const methodNotAllowed = await callWorker(
      new Request(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`, {
        method: "POST",
      }),
      mockEnv
    );
    expect(methodNotAllowed?.status).toBe(405);
  });

  it("validates upgrade header, token entropy, and role", async () => {
    const noUpgrade = await callWorker(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`, false),
      mockEnv
    );
    expect(noUpgrade?.status).toBe(426);

    const shortToken = await callWorker(
      makeWsRequest("https://relay.example/ws?token=short&role=ide"),
      mockEnv
    );
    expect(shortToken?.status).toBe(400);

    const badRole = await callWorker(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=admin`),
      mockEnv
    );
    expect(badRole?.status).toBe(400);

    const valid = await callWorker(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`),
      mockEnv
    );
    expect(valid?.status).toBe(200);
    expect(await valid?.text()).toBe("routed");
  });
});

describe("Room Durable Object", () => {
  const originalWebSocketPair = (globalThis as { WebSocketPair?: unknown }).WebSocketPair;
  const originalResponse = globalThis.Response;

  beforeEach(() => {
    class MockWebSocketPair {
      0: FakeWebSocket;
      1: FakeWebSocket;
      constructor() {
        const a = new FakeWebSocket();
        const b = new FakeWebSocket();
        a.pair = b;
        b.pair = a;
        this[0] = a;
        this[1] = b;
      }
    }

    class MockResponse extends originalResponse {
      override readonly webSocket: WebSocket | null;
      constructor(body?: BodyInit | null, init?: ResponseInit & { webSocket?: WebSocket }) {
        const status = init?.status === 101 ? 200 : init?.status;
        super(body, status !== undefined ? { ...init, status } : init);
        this.webSocket = init?.webSocket ?? null;
        if (init?.status === 101) {
          Object.defineProperty(this, "status", { value: 101 });
        }
      }
    }

    (globalThis as { WebSocketPair?: unknown }).WebSocketPair = MockWebSocketPair;
    globalThis.Response = MockResponse as typeof Response;
  });

  afterEach(() => {
    (globalThis as { WebSocketPair?: unknown }).WebSocketPair = originalWebSocketPair;
    globalThis.Response = originalResponse;
  });

  it("enforces 1 IDE and MAX_CLIENTS_PER_ROOM clients", () => {
    const state = new FakeDurableObjectState();
    const room = new Room(state as unknown as DurableObjectState);

    const ide1 = room.fetch(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`)
    );
    expect(ide1.status).toBe(101);

    const ide2 = room.fetch(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`)
    );
    expect(ide2.status).toBe(409);

    for (let i = 0; i < MAX_CLIENTS_PER_ROOM; i++) {
      const clientRes = room.fetch(
        makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`)
      );
      expect(clientRes.status).toBe(101);
    }

    const extraClient = room.fetch(
      makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`)
    );
    expect(extraClient.status).toBe(429);
  });

  it("routes opaque payloads between IDE and clients and answers heartbeat", () => {
    const state = new FakeDurableObjectState();
    const room = new Room(state as unknown as DurableObjectState);

    room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`));
    room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`));
    room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`));

    const [ideWs] = state.getWebSockets("ide") as unknown as FakeWebSocket[];
    const [client1, client2] = state.getWebSockets("client") as unknown as FakeWebSocket[];

    expect(ideWs).toBeDefined();
    expect(client1).toBeDefined();
    expect(client2).toBeDefined();

    // IDE -> all clients
    room.webSocketMessage(ideWs as unknown as WebSocket, "ciphertext-from-ide");
    expect(client1?.sent).toEqual(["ciphertext-from-ide"]);
    expect(client2?.sent).toEqual(["ciphertext-from-ide"]);
    expect(ideWs?.sent).toEqual([]);

    // Client -> IDE only
    room.webSocketMessage(client1 as unknown as WebSocket, "ciphertext-from-client");
    expect(ideWs?.sent).toEqual(["ciphertext-from-client"]);
    expect(client2?.sent).toEqual(["ciphertext-from-ide"]);

    // Heartbeat stays local to sender
    room.webSocketMessage(client1 as unknown as WebSocket, HEARTBEAT_PING);
    expect(client1?.sent).toEqual(["ciphertext-from-ide", HEARTBEAT_PONG]);
    expect(ideWs?.sent).toEqual(["ciphertext-from-client"]);

    // Close and error cleanup
    room.webSocketClose(client1 as unknown as WebSocket, 1000, "bye");
    expect(client1?.closedWith).toEqual({ code: 1000, reason: "bye" });

    room.webSocketError(client2 as unknown as WebSocket);
    expect(client2?.closedWith).toEqual({
      code: 1011,
      reason: "WebSocket error",
    });
  });

  it("rejects messages exceeding MAX_MESSAGE_BYTES", () => {
    const state = new FakeDurableObjectState();
    const room = new Room(state as unknown as DurableObjectState);

    room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`));
    room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`));

    const [ideWs] = state.getWebSockets("ide") as unknown as FakeWebSocket[];
    const [clientWs] = state.getWebSockets("client") as unknown as FakeWebSocket[];

    const oversizedString = "x".repeat(MAX_MESSAGE_BYTES + 1);
    room.webSocketMessage(clientWs as unknown as WebSocket, oversizedString);
    expect(clientWs?.closedWith).toEqual({ code: 1009, reason: "Message too big" });
    expect(ideWs?.sent).toEqual([]);

    const oversizedBuffer = new ArrayBuffer(MAX_MESSAGE_BYTES + 1);
    room.webSocketMessage(ideWs as unknown as WebSocket, oversizedBuffer);
    expect(ideWs?.closedWith).toEqual({ code: 1009, reason: "Message too big" });
    expect(clientWs?.sent).toEqual([]);
  });

  it("enforces per-socket rate limit and resets after window", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
      const state = new FakeDurableObjectState();
      const room = new Room(state as unknown as DurableObjectState);

      room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`));
      room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=client`));

      const [ideWs] = state.getWebSockets("ide") as unknown as FakeWebSocket[];
      const [clientWs] = state.getWebSockets("client") as unknown as FakeWebSocket[];

      for (let i = 0; i < RATE_LIMIT_MAX_MESSAGES; i++) {
        room.webSocketMessage(clientWs as unknown as WebSocket, `msg-${String(i)}`);
      }
      expect(clientWs?.closedWith).toBeNull();
      expect(ideWs?.sent).toHaveLength(RATE_LIMIT_MAX_MESSAGES);

      // Next message in same window triggers rate limit
      room.webSocketMessage(clientWs as unknown as WebSocket, "overflow");
      expect(clientWs?.closedWith).toEqual({ code: 1008, reason: "Rate limit exceeded" });
      expect(ideWs?.sent).toHaveLength(RATE_LIMIT_MAX_MESSAGES);

      // Advancing past the window allows new messages
      vi.advanceTimersByTime(RATE_LIMIT_WINDOW_MS);
      room.webSocketMessage(ideWs as unknown as WebSocket, "after-window");
      expect(clientWs?.sent).toEqual(["after-window"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("schedules idle expiration alarm and cleans up room on alarm", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      const state = new FakeDurableObjectState();
      const room = new Room(state as unknown as DurableObjectState);

      room.fetch(makeWsRequest(`https://relay.example/ws?token=${VALID_TOKEN}&role=ide`));
      expect(state.scheduledAlarm).toBe(1_000_000 + IDLE_TIMEOUT_MS);

      vi.advanceTimersByTime(5_000);
      const [ideWs] = state.getWebSockets("ide") as unknown as FakeWebSocket[];
      room.webSocketMessage(ideWs as unknown as WebSocket, "keep-active");
      expect(state.scheduledAlarm).toBe(1_005_000 + IDLE_TIMEOUT_MS);

      await room.alarm();
      expect(ideWs?.closedWith).toEqual({ code: 1000, reason: "Room idle timeout" });
      expect(state.deletedAll).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

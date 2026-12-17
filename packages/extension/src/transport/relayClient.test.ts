import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawData } from "ws";
import {
  buildRelayWsUrl,
  computeBackoffDelay,
  RelayClient,
  type RelayConnectionState,
  type WebSocketLike,
} from "./relayClient.js";

class MockWebSocket extends EventEmitter implements WebSocketLike {
  readyState = 0; // CONNECTING
  sent: string[] = [];
  closed = false;

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  emitOpen(): void {
    this.readyState = 1;
    this.emit("open");
  }

  emitMessage(data: RawData): void {
    this.emit("message", data);
  }

  emitClose(code = 1006): void {
    this.readyState = 3;
    this.emit("close", code, Buffer.alloc(0));
  }
}

const noopLogger = {
  info: (): void => {},
  warn: (): void => {},
  error: (): void => {},
};

describe("RelayClient", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds ws/wss URLs and computes capped exponential backoff", () => {
    expect(buildRelayWsUrl("http://127.0.0.1:8787", "tok123")).toBe(
      "ws://127.0.0.1:8787/ws?token=tok123&role=ide"
    );
    expect(buildRelayWsUrl("https://relay.example/app#hash", "tok123")).toBe(
      "wss://relay.example/ws?token=tok123&role=ide"
    );

    expect(computeBackoffDelay(0, 1000, 30000)).toBe(1000);
    expect(computeBackoffDelay(1, 1000, 30000)).toBe(2000);
    expect(computeBackoffDelay(2, 1000, 30000)).toBe(4000);
    expect(computeBackoffDelay(10, 1000, 30000)).toBe(30000);
  });

  it("connects, filters pong, sends heartbeat, and reconnects with backoff", () => {
    const sockets: MockWebSocket[] = [];
    const states: RelayConnectionState[] = [];
    const received: string[] = [];

    const client = new RelayClient({
      logger: noopLogger,
      baseBackoffMs: 1000,
      maxBackoffMs: 4000,
      heartbeatIntervalMs: 5000,
      createWebSocket: () => {
        const ws = new MockWebSocket();
        sockets.push(ws);
        return ws;
      },
      onStateChange: (s) => states.push(s),
      onMessage: (msg) => received.push(msg),
    });

    client.connect("ws://127.0.0.1:8787/ws?token=abc&role=ide");
    expect(states).toEqual(["connecting"]);
    expect(sockets).toHaveLength(1);

    sockets[0]?.emitOpen();
    expect(states).toEqual(["connecting", "connected"]);

    // Heartbeat ping sent on interval; pong reply filtered from onMessage
    vi.advanceTimersByTime(5000);
    expect(sockets[0]?.sent).toEqual(["ping"]);
    sockets[0]?.emitMessage(Buffer.from("pong"));
    sockets[0]?.emitMessage(Buffer.from("encrypted-payload"));
    expect(received).toEqual(["encrypted-payload"]);

    expect(client.send("outbound")).toBe(true);
    expect(sockets[0]?.sent).toEqual(["ping", "outbound"]);

    // Unexpected close triggers backoff reconnect (1000ms)
    sockets[0]?.emitClose(1006);
    expect(client.getState()).toBe("reconnecting");

    vi.advanceTimersByTime(999);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    // Second failure backs off to 2000ms
    sockets[1]?.emitClose(1006);
    vi.advanceTimersByTime(1999);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);

    // Manual disconnect stops reconnection
    client.disconnect();
    expect(client.getState()).toBe("disconnected");
    vi.advanceTimersByTime(10000);
    expect(sockets).toHaveLength(3);
  });
});

import {
  buildPairingUrl,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
} from "@remote-code/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StorageLike } from "../lib/pairingStorage.js";
import {
  buildClientWsUrl,
  useConnectionStore,
  type BrowserWebSocketLike,
} from "./connectionStore.js";

class MockBrowserWebSocket implements BrowserWebSocketLike {
  readyState = 0;
  sent: string[] = [];
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent<unknown>) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
  }

  triggerOpen(): void {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }

  triggerClose(): void {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe("connectionStore", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useConnectionStore.getState().unpair();
  });

  afterEach(() => {
    useConnectionStore.getState().unpair();
    vi.useRealTimers();
  });

  it("builds ws/wss URLs for client role", () => {
    expect(buildClientWsUrl("https://relay.example", "tok")).toBe(
      "wss://relay.example/ws?token=tok&role=client"
    );
    expect(buildClientWsUrl("http://127.0.0.1:8787", "tok")).toBe(
      "ws://127.0.0.1:8787/ws?token=tok&role=client"
    );
  });

  it("pairs from URL, persists device, queues offline messages, and reconnects", async () => {
    const sockets: MockBrowserWebSocket[] = [];
    const storage = createMemoryStorage();

    useConnectionStore.getState().configure({
      storage,
      createWebSocket: () => {
        const ws = new MockBrowserWebSocket();
        sockets.push(ws);
        return ws;
      },
    });

    const token = generatePairingToken();
    const keyBase64Url = await exportE2EKey(await generateE2EKey());
    const pairingUrl = buildPairingUrl({
      baseUrl: "https://relay.example/",
      token,
      keyBase64Url,
    });

    const pairedFromUrl = await useConnectionStore.getState().initFromLocation(pairingUrl);
    expect(pairedFromUrl).toBe(true);
    expect(useConnectionStore.getState().status).toBe("connecting");
    expect(sockets).toHaveLength(1);

    // Queue message while connecting
    const sentImmediately = await useConnectionStore.getState().sendMessage({
      v: 1,
      type: "PING",
      ts: 1,
    });
    expect(sentImmediately).toBe(false);
    expect(useConnectionStore.getState().queuedMessages).toHaveLength(1);

    // Open flushes queue as encrypted envelope
    sockets[0]?.triggerOpen();
    expect(useConnectionStore.getState().status).toBe("connected");
    await vi.waitFor(() => {
      expect(sockets[0]?.sent).toHaveLength(1);
    });
    expect(useConnectionStore.getState().queuedMessages).toHaveLength(0);
    expect(sockets[0]?.sent[0]).toContain('"alg":"A256GCM"');

    // Unexpected close triggers reconnecting with backoff
    sockets[0]?.triggerClose();
    expect(useConnectionStore.getState().status).toBe("reconnecting");
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);

    // Unpair clears persistence and resets state
    useConnectionStore.getState().unpair();
    expect(useConnectionStore.getState().status).toBe("unpaired");

    const restored = await useConnectionStore.getState().initFromLocation("https://relay.example/");
    expect(restored).toBe(false);
    expect(useConnectionStore.getState().status).toBe("unpaired");
  });
});

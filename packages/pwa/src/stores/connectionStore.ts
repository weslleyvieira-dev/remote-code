import {
  importE2EKey,
  type ClientToIdeMessage,
  type IdeToClientMessage,
} from "@remote-code/protocol";
import { create } from "zustand";
import { decryptIdeMessage, encryptClientMessage } from "../lib/e2e.js";
import {
  clearStoredPairing,
  loadStoredPairing,
  parseAndStorePairingUrl,
  type StorageLike,
  type StoredPairing,
} from "../lib/pairingStorage.js";

export type PwaConnectionStatus =
  "unpaired" | "connecting" | "connected" | "reconnecting" | "offline" | "error";

export interface BrowserWebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: Event) => void) | null;
  onmessage: ((ev: MessageEvent<unknown>) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onclose: ((ev: CloseEvent) => void) | null;
}

export interface ConnectionDependencies {
  createWebSocket?: (url: string) => BrowserWebSocketLike;
  storage?: StorageLike | null;
  onIdeMessage?: (message: IdeToClientMessage) => void;
}

const WS_OPEN = 1;
const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 25_000;

export function buildClientWsUrl(baseUrl: string, token: string): string {
  const url = new URL(baseUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  url.search = "";
  url.hash = "";
  url.searchParams.set("token", token);
  url.searchParams.set("role", "client");
  return url.toString();
}

export interface ConnectionState {
  status: PwaConnectionStatus;
  pairing: StoredPairing | null;
  key: CryptoKey | null;
  error: string | null;
  reconnectAttempt: number;
  queuedMessages: ClientToIdeMessage[];

  configure: (deps: ConnectionDependencies) => void;
  initFromLocation: (currentUrl: string) => Promise<boolean>;
  pairWithUrl: (rawUrl: string) => Promise<void>;
  connect: () => void;
  unpair: () => void;
  sendMessage: (message: ClientToIdeMessage) => Promise<boolean>;
  setOffline: (offline: boolean) => void;
}

let activeWs: BrowserWebSocketLike | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let manualClose = false;

let deps: ConnectionDependencies = {};

function clearTimers(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (heartbeatTimer !== null) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function getOpenSocket(): BrowserWebSocketLike | null {
  if (!activeWs || activeWs.readyState !== WS_OPEN) {
    return null;
  }
  return activeWs;
}

function closeActiveSocket(): void {
  if (!activeWs) {
    return;
  }
  const ws = activeWs;
  activeWs = null;
  ws.onopen = null;
  ws.onmessage = null;
  ws.onerror = null;
  ws.onclose = null;
  try {
    ws.close(1000, "Client closing");
  } catch {
    // Ignore close errors.
  }
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  status: "unpaired",
  pairing: null,
  key: null,
  error: null,
  reconnectAttempt: 0,
  queuedMessages: [],

  configure: (nextDeps) => {
    deps = { ...deps, ...nextDeps };
  },

  initFromLocation: async (currentUrl) => {
    try {
      const pairing = parseAndStorePairingUrl(currentUrl, deps.storage);
      const key = await importE2EKey(pairing.keyBase64Url, false);
      set({ pairing, key, error: null, reconnectAttempt: 0 });
      get().connect();
      return true;
    } catch {
      const stored = loadStoredPairing(deps.storage);
      if (!stored) {
        set({ status: "unpaired", pairing: null, key: null });
        return false;
      }
      try {
        const key = await importE2EKey(stored.keyBase64Url, false);
        set({ pairing: stored, key, error: null, reconnectAttempt: 0 });
        get().connect();
        return false;
      } catch {
        clearStoredPairing(deps.storage);
        set({
          status: "unpaired",
          pairing: null,
          key: null,
          error: "Credenciais salvas inválidas. Pareie novamente.",
        });
        return false;
      }
    }
  },

  pairWithUrl: async (rawUrl) => {
    const pairing = parseAndStorePairingUrl(rawUrl, deps.storage);
    const key = await importE2EKey(pairing.keyBase64Url, false);
    set({ pairing, key, error: null, reconnectAttempt: 0 });
    get().connect();
  },

  connect: () => {
    const { pairing, key, reconnectAttempt } = get();
    if (!pairing || !key) {
      set({ status: "unpaired" });
      return;
    }

    if (typeof navigator !== "undefined" && "onLine" in navigator && !navigator.onLine) {
      set({ status: "offline" });
      return;
    }

    clearTimers();
    closeActiveSocket();
    manualClose = false;

    set({
      status: reconnectAttempt > 0 ? "reconnecting" : "connecting",
      error: null,
    });

    const wsUrl = buildClientWsUrl(pairing.relayBaseUrl, pairing.token);
    const factory = deps.createWebSocket ?? ((url: string) => new WebSocket(url));

    let ws: BrowserWebSocketLike;
    try {
      ws = factory(wsUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao abrir WebSocket";
      set({ status: "error", error: message });
      return;
    }

    activeWs = ws;

    ws.onopen = () => {
      if (activeWs !== ws) {
        return;
      }
      set({ status: "connected", error: null, reconnectAttempt: 0 });

      heartbeatTimer = setInterval(() => {
        if (activeWs === ws && ws.readyState === WS_OPEN) {
          ws.send("ping");
        }
      }, HEARTBEAT_INTERVAL_MS);

      const queued = get().queuedMessages;
      if (queued.length > 0) {
        set({ queuedMessages: [] });
        for (const msg of queued) {
          void get().sendMessage(msg);
        }
      }
    };

    ws.onmessage = (event) => {
      if (activeWs !== ws || typeof event.data !== "string") {
        return;
      }
      if (event.data === "pong") {
        return;
      }
      const currentKey = get().key;
      if (!currentKey) {
        return;
      }
      void decryptIdeMessage(currentKey, event.data)
        .then((msg) => {
          deps.onIdeMessage?.(msg);
        })
        .catch(() => {
          set({
            error: "Falha ao decifrar mensagem. Verifique se a chave E2E confere.",
          });
        });
    };

    ws.onerror = () => {
      if (activeWs !== ws) {
        return;
      }
      set({ error: "Erro na conexão com o relay." });
    };

    ws.onclose = () => {
      if (activeWs !== ws) {
        return;
      }
      clearTimers();
      activeWs = null;
      if (manualClose) {
        set({ status: "unpaired" });
        return;
      }
      const attempt = get().reconnectAttempt;
      const delay = Math.min(BASE_BACKOFF_MS * Math.pow(2, attempt), MAX_BACKOFF_MS);
      set({ status: "reconnecting", reconnectAttempt: attempt + 1 });
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        get().connect();
      }, delay);
    };
  },

  unpair: () => {
    manualClose = true;
    clearTimers();
    closeActiveSocket();
    clearStoredPairing(deps.storage);
    set({
      status: "unpaired",
      pairing: null,
      key: null,
      error: null,
      reconnectAttempt: 0,
      queuedMessages: [],
    });
  },

  sendMessage: async (message) => {
    const { key, status } = get();
    if (!key) {
      return false;
    }
    if (status !== "connected" || !getOpenSocket()) {
      set((state) => ({ queuedMessages: [...state.queuedMessages, message] }));
      return false;
    }
    const encrypted = await encryptClientMessage(key, message);
    const socket = getOpenSocket();
    if (!socket || get().status !== "connected") {
      set((state) => ({ queuedMessages: [...state.queuedMessages, message] }));
      return false;
    }
    socket.send(encrypted);
    return true;
  },

  setOffline: (offline) => {
    if (offline) {
      clearTimers();
      closeActiveSocket();
      set({ status: "offline" });
      return;
    }
    if (get().pairing && get().key) {
      get().connect();
    }
  },
}));

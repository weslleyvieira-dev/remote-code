import WebSocket, { type RawData } from "ws";

export type RelayConnectionState = "disconnected" | "connecting" | "connected" | "reconnecting";

export interface RelayLogger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: "open", listener: () => void): this;
  on(event: "message", listener: (data: RawData) => void): this;
  on(event: "close", listener: (code: number, reason: Buffer) => void): this;
  on(event: "error", listener: (error: Error) => void): this;
  removeAllListeners(): this;
}

export interface RelayClientOptions {
  logger: RelayLogger;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  heartbeatIntervalMs?: number;
  createWebSocket?: (url: string) => WebSocketLike;
  onStateChange?: (state: RelayConnectionState) => void;
  onMessage?: (payload: string) => void;
  onError?: (error: Error) => void;
}

const WS_OPEN = 1;
const HEARTBEAT_PING = "ping";
const HEARTBEAT_PONG = "pong";

export function buildRelayWsUrl(baseUrl: string, token: string): string {
  const url = new URL(baseUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  url.search = "";
  url.hash = "";
  url.searchParams.set("token", token);
  url.searchParams.set("role", "ide");
  return url.toString();
}

export function computeBackoffDelay(
  attempt: number,
  baseBackoffMs: number,
  maxBackoffMs: number
): number {
  const exponential = baseBackoffMs * Math.pow(2, Math.max(0, attempt));
  return Math.min(exponential, maxBackoffMs);
}

/**
 * WebSocket client for the Cloudflare relay with automatic exponential backoff
 * reconnection and text ping/pong heartbeat.
 */
export class RelayClient {
  private readonly logger: RelayLogger;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly createWebSocket: (url: string) => WebSocketLike;
  private readonly onStateChange?: (state: RelayConnectionState) => void;
  private readonly onMessage?: (payload: string) => void;
  private readonly onError?: (error: Error) => void;

  private ws: WebSocketLike | null = null;
  private wsUrl: string | null = null;
  private state: RelayConnectionState = "disconnected";
  private manualDisconnect = false;
  private disposed = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RelayClientOptions) {
    this.logger = options.logger;
    this.baseBackoffMs = options.baseBackoffMs ?? 1_000;
    this.maxBackoffMs = options.maxBackoffMs ?? 30_000;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 25_000;
    this.createWebSocket = options.createWebSocket ?? ((url) => new WebSocket(url));
    if (options.onStateChange) {
      this.onStateChange = options.onStateChange;
    }
    if (options.onMessage) {
      this.onMessage = options.onMessage;
    }
    if (options.onError) {
      this.onError = options.onError;
    }
  }

  getState(): RelayConnectionState {
    return this.state;
  }

  connect(wsUrl: string): void {
    if (this.disposed) {
      return;
    }
    this.clearTimers();
    this.cleanupSocket();
    this.wsUrl = wsUrl;
    this.manualDisconnect = false;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  disconnect(): void {
    this.manualDisconnect = true;
    this.reconnectAttempt = 0;
    this.clearTimers();
    this.cleanupSocket();
    this.setState("disconnected");
  }

  send(payload: string): boolean {
    if (!this.ws || this.ws.readyState !== WS_OPEN) {
      return false;
    }
    try {
      this.ws.send(payload);
      return true;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Relay send failed: ${err.message}`);
      this.onError?.(err);
      return false;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.disconnect();
  }

  private openSocket(): void {
    if (this.disposed || this.manualDisconnect || !this.wsUrl) {
      return;
    }

    this.setState(this.reconnectAttempt > 0 ? "reconnecting" : "connecting");

    let socket: WebSocketLike;
    try {
      socket = this.createWebSocket(this.wsUrl);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to create WebSocket: ${err.message}`);
      this.onError?.(err);
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.on("open", () => {
      if (this.ws !== socket) {
        return;
      }
      this.reconnectAttempt = 0;
      this.setState("connected");
      this.startHeartbeat();
      this.logger.info("Connected to relay.");
    });

    socket.on("message", (data: RawData) => {
      if (this.ws !== socket) {
        return;
      }
      const text = rawDataToString(data);
      if (text === HEARTBEAT_PONG) {
        return;
      }
      this.onMessage?.(text);
    });

    socket.on("error", (error: Error) => {
      if (this.ws !== socket) {
        return;
      }
      this.logger.warn(`Relay WebSocket error: ${error.message}`);
      this.onError?.(error);
    });

    socket.on("close", (code: number) => {
      if (this.ws !== socket) {
        return;
      }
      this.stopHeartbeat();
      this.ws = null;
      if (this.manualDisconnect || this.disposed) {
        this.setState("disconnected");
        return;
      }
      this.logger.warn(`Relay connection closed (code ${String(code)}).`);
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect || this.disposed || !this.wsUrl) {
      this.setState("disconnected");
      return;
    }
    const delay = computeBackoffDelay(this.reconnectAttempt, this.baseBackoffMs, this.maxBackoffMs);
    this.reconnectAttempt += 1;
    this.setState("reconnecting");
    this.logger.info(
      `Reconnecting to relay in ${String(delay)}ms (attempt ${String(this.reconnectAttempt)}).`
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WS_OPEN) {
        try {
          this.ws.send(HEARTBEAT_PING);
        } catch {
          // Close event will trigger reconnection.
        }
      }
    }, this.heartbeatIntervalMs);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private cleanupSocket(): void {
    if (!this.ws) {
      return;
    }
    const current = this.ws;
    this.ws = null;
    current.removeAllListeners();
    try {
      current.close(1000, "Client closing");
    } catch {
      // Ignore cleanup errors.
    }
  }

  private setState(next: RelayConnectionState): void {
    if (this.state !== next) {
      this.state = next;
      this.onStateChange?.(next);
    }
  }
}

function rawDataToString(data: RawData): string {
  if (typeof data === "string") {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  return Buffer.from(data).toString("utf8");
}

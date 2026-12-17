import type { ChatMessage } from "@remote-code/protocol";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseTranscriptLine } from "./transcriptParser.js";

export function getAntigravityBrainDir(): string {
  return path.join(os.homedir(), ".gemini", "antigravity", "brain");
}

export function getTranscriptPath(
  conversationId: string,
  brainDir = getAntigravityBrainDir()
): string {
  return path.join(brainDir, conversationId, ".system_generated", "logs", "transcript.jsonl");
}

export interface TranscriptWatcherOptions {
  filePath: string;
  sessionId: string;
  onMessages: (messages: ChatMessage[]) => void;
  onError?: (error: Error) => void;
  pollIntervalMs?: number;
}

/**
 * Incrementally tails an Antigravity `transcript.jsonl` file using byte offsets,
 * buffering incomplete trailing lines and ignoring corrupted JSONL entries.
 */
export class TranscriptWatcher {
  private readonly filePath: string;
  private readonly sessionId: string;
  private readonly onMessages: (messages: ChatMessage[]) => void;
  private readonly onError?: (error: Error) => void;
  private readonly pollIntervalMs: number;

  private byteOffset = 0;
  private lineCounter = 0;
  private pendingBuffer = "";
  private reading = false;
  private disposed = false;
  private watcher: fs.FSWatcher | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: TranscriptWatcherOptions) {
    this.filePath = options.filePath;
    this.sessionId = options.sessionId;
    this.onMessages = options.onMessages;
    if (options.onError) {
      this.onError = options.onError;
    }
    this.pollIntervalMs = options.pollIntervalMs ?? 1_000;
  }

  getByteOffset(): number {
    return this.byteOffset;
  }

  start(): void {
    if (this.disposed) {
      return;
    }
    void this.poll();

    try {
      const dir = path.dirname(this.filePath);
      const base = path.basename(this.filePath);
      if (fs.existsSync(dir)) {
        this.watcher = fs.watch(dir, (_event, filename) => {
          if (!filename || filename === base) {
            void this.poll();
          }
        });
      }
    } catch {
      // Fallback polling timer handles environments where fs.watch is unavailable.
    }

    if (this.pollIntervalMs > 0) {
      this.pollTimer = setInterval(() => {
        void this.poll();
      }, this.pollIntervalMs);
    }
  }

  async poll(): Promise<void> {
    if (this.disposed || this.reading) {
      return;
    }
    this.reading = true;

    try {
      let stats: fs.Stats;
      try {
        stats = await fs.promises.stat(this.filePath);
      } catch (error) {
        const err = error as NodeJS.ErrnoException;
        if (err.code === "ENOENT") {
          return;
        }
        throw error;
      }

      if (stats.size < this.byteOffset) {
        // File was truncated or recreated; reset tail state.
        this.byteOffset = 0;
        this.lineCounter = 0;
        this.pendingBuffer = "";
      }

      const bytesToRead = stats.size - this.byteOffset;
      if (bytesToRead <= 0) {
        return;
      }

      const handle = await fs.promises.open(this.filePath, "r");
      try {
        const buffer = Buffer.allocUnsafe(bytesToRead);
        const { bytesRead } = await handle.read(buffer, 0, bytesToRead, this.byteOffset);
        if (bytesRead <= 0) {
          return;
        }

        this.byteOffset += bytesRead;
        const chunk = buffer.subarray(0, bytesRead).toString("utf8");
        this.processChunk(chunk);
      } finally {
        await handle.close();
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.onError?.(err);
    } finally {
      this.reading = false;
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private processChunk(chunk: string): void {
    const combined = this.pendingBuffer + chunk;
    const lines = combined.split(/\r?\n/);
    this.pendingBuffer = lines.pop() ?? "";

    const messages: ChatMessage[] = [];
    for (const line of lines) {
      const msg = parseTranscriptLine(line, this.sessionId, this.lineCounter);
      if (msg) {
        this.lineCounter += 1;
        messages.push(msg);
      }
    }

    if (messages.length > 0) {
      this.onMessages(messages);
    }
  }
}

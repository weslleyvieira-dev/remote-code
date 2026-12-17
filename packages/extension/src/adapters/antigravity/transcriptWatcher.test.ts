import type { ChatMessage } from "@remote-code/protocol";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseTranscriptLine } from "./transcriptParser.js";
import { getTranscriptPath, TranscriptWatcher } from "./transcriptWatcher.js";

const FIXTURE_PATH = path.join(__dirname, "__fixtures__", "sample-transcript.jsonl");

describe("transcriptParser", () => {
  it("parses anonymized transcript fixture and skips corrupted lines", () => {
    const raw = fs.readFileSync(FIXTURE_PATH, "utf8");
    const lines = raw.split(/\r?\n/);

    const messages = lines
      .map((line, index) => parseTranscriptLine(line, "conv-anon", index))
      .filter((msg): msg is ChatMessage => msg !== null);

    expect(messages).toHaveLength(4);
    expect(messages.map((m) => [m.id, m.role, m.status])).toEqual([
      ["conv-anon:0", "user", "done"],
      ["conv-anon:1", "thinking", "done"],
      ["conv-anon:2", "tool", "streaming"],
      ["conv-anon:3", "assistant", "done"],
    ]);
    expect(messages[2]?.toolName).toBe("read_file");
    expect(messages[3]?.content).toBe("O arquivo exporta o protocolo v1.");
  });
});

describe("TranscriptWatcher", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it("reads only newly appended bytes, buffers partial lines, and handles truncation", async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "rc-transcript-"));
    tempDirs.push(tempDir);

    const filePath = getTranscriptPath("session-1", tempDir);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      '{"step_index":0,"source":"user","type":"USER_INPUT","status":"DONE","created_at":"2026-12-17T10:00:00Z","content":"Oi"}\n',
      "utf8"
    );

    const received: ChatMessage[] = [];
    const watcher = new TranscriptWatcher({
      filePath,
      sessionId: "session-1",
      pollIntervalMs: 0,
      onMessages: (msgs) => received.push(...msgs),
    });

    await watcher.poll();
    expect(received).toHaveLength(1);
    expect(received[0]?.content).toBe("Oi");
    const offsetAfterFirst = watcher.getByteOffset();
    expect(offsetAfterFirst).toBeGreaterThan(0);

    // Append partial line without trailing newline
    fs.appendFileSync(
      filePath,
      '{"step_index":1,"source":"model","type":"PLANNER_RESPONSE",',
      "utf8"
    );
    await watcher.poll();
    expect(received).toHaveLength(1);

    // Complete the partial line
    fs.appendFileSync(
      filePath,
      '"status":"DONE","created_at":"2026-12-17T10:00:01Z","content":"Tudo bem!"}\n',
      "utf8"
    );
    await watcher.poll();
    expect(received).toHaveLength(2);
    expect(received[1]?.content).toBe("Tudo bem!");
    expect(watcher.getByteOffset()).toBeGreaterThan(offsetAfterFirst);

    // Truncate/rewrite file resets byteOffset
    fs.writeFileSync(
      filePath,
      '{"step_index":0,"source":"user","type":"USER_INPUT","status":"DONE","created_at":"2026-12-17T10:05:00Z","content":"Nova"}\n',
      "utf8"
    );
    await watcher.poll();
    expect(received).toHaveLength(3);
    expect(received[2]?.content).toBe("Nova");

    watcher.dispose();
  });
});

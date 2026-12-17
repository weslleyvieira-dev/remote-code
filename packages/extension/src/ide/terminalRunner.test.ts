import { describe, expect, it } from "vitest";
import { isTerminalCommandAllowed, TerminalRunner, type TerminalHost } from "./terminalRunner.js";

describe("TerminalRunner", () => {
  it("validates terminal allowlist and blocks shell chaining metacharacters", () => {
    const allowlist = ["git status", "pnpm test"];
    expect(isTerminalCommandAllowed("git status", allowlist)).toBe(true);
    expect(isTerminalCommandAllowed("pnpm test --watch", allowlist)).toBe(true);
    expect(isTerminalCommandAllowed("git status && whoami", allowlist)).toBe(false);
    expect(isTerminalCommandAllowed("git status; ls", allowlist)).toBe(false);
    expect(isTerminalCommandAllowed("rm -rf /", allowlist)).toBe(false);
  });

  it("streams output chunks and exitCode via Shell Integration", async () => {
    let endListener: ((id: string, code: number | undefined) => void) | null = null;

    const host: TerminalHost = {
      getAllowedCommands: () => ["git status"],
      getOrCreateTerminal: () =>
        Promise.resolve({
          id: "term-1",
          hasShellIntegration: true,
          executeCommand: () => ({
            async *read() {
              await Promise.resolve();
              yield "On branch main\n";
              yield "nothing to commit\n";
              endListener?.("term-1", 0);
            },
          }),
        }),
      onExecutionEnd: (listener) => {
        endListener = listener;
        return {
          dispose: () => {
            endListener = null;
          },
        };
      },
    };

    const runner = new TerminalRunner(host);
    const chunks: string[] = [];
    let exitCode: number | undefined;

    const res = await runner.run("git status", undefined, {
      onChunk: (_id, chunk) => {
        chunks.push(chunk);
      },
      onExit: (_id, code) => {
        exitCode = code;
      },
    });

    expect(res.ok).toBe(true);
    expect(chunks.join("")).toBe("On branch main\nnothing to commit\n");
    expect(exitCode).toBe(0);
  });

  it("returns error when Shell Integration is not active", async () => {
    const host: TerminalHost = {
      getAllowedCommands: () => ["git status"],
      getOrCreateTerminal: () =>
        Promise.resolve({
          id: "term-2",
          hasShellIntegration: false,
          executeCommand: () => ({
            async *read() {
              await Promise.resolve();
              yield "";
            },
          }),
        }),
      onExecutionEnd: () => ({ dispose: () => {} }),
    };

    const runner = new TerminalRunner(host);
    const res = await runner.run("git status", undefined, {
      onChunk: () => {},
      onExit: () => {},
    });

    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Shell Integration/i);
  });
});

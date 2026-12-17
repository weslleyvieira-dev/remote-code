import { z } from "zod";

export const DEFAULT_ALLOWED_TERMINAL_COMMANDS = [
  "git status",
  "git diff",
  "git log",
  "pnpm test",
  "pnpm lint",
  "pnpm typecheck",
  "pnpm build",
] as const;

const TerminalAllowlistSchema = z.array(z.string().min(1));

const SHELL_METACHARS_REGEX = /[;&|`$<>]/;

export function isTerminalCommandAllowed(command: string, allowlist: readonly string[]): boolean {
  const trimmed = command.trim();
  if (!trimmed || SHELL_METACHARS_REGEX.test(trimmed)) {
    return false;
  }

  return allowlist.some((prefix) => {
    const cleanPrefix = prefix.trim();
    if (!cleanPrefix) {
      return false;
    }
    return trimmed === cleanPrefix || trimmed.startsWith(`${cleanPrefix} `);
  });
}

export interface ShellExecutionLike {
  read: () => AsyncIterable<string>;
}

export interface TerminalLike {
  id: string;
  hasShellIntegration: boolean;
  executeCommand: (command: string) => ShellExecutionLike;
}

export interface TerminalHost {
  getOrCreateTerminal: (terminalId?: string) => Promise<TerminalLike>;
  getAllowedCommands: () => unknown;
  onExecutionEnd: (listener: (terminalId: string, exitCode: number | undefined) => void) => {
    dispose: () => void;
  };
}

export interface TerminalRunCallbacks {
  onChunk: (terminalId: string, chunk: string) => void;
  onExit: (terminalId: string, exitCode: number) => void;
}

export class TerminalRunner {
  private readonly host: TerminalHost;

  constructor(host: TerminalHost) {
    this.host = host;
  }

  private resolveAllowlist(): string[] {
    const raw = this.host.getAllowedCommands();
    const parsed = TerminalAllowlistSchema.safeParse(raw);
    return parsed.success ? parsed.data : [...DEFAULT_ALLOWED_TERMINAL_COMMANDS];
  }

  async run(
    command: string,
    terminalId: string | undefined,
    callbacks: TerminalRunCallbacks
  ): Promise<{ ok: boolean; terminalId?: string; error?: string }> {
    const allowlist = this.resolveAllowlist();
    if (!isTerminalCommandAllowed(command, allowlist)) {
      return {
        ok: false,
        error: "Comando de terminal não permitido pela allowlist ou contém operadores bloqueados.",
      };
    }

    const terminal = await this.host.getOrCreateTerminal(terminalId);
    if (!terminal.hasShellIntegration) {
      return {
        ok: false,
        terminalId: terminal.id,
        error: "Shell Integration ainda não está ativa neste terminal do VS Code.",
      };
    }

    let resolvedExitCode = 0;
    const subscription = this.host.onExecutionEnd((endedId, exitCode) => {
      if (endedId === terminal.id && exitCode !== undefined) {
        resolvedExitCode = exitCode;
      }
    });

    try {
      const execution = terminal.executeCommand(command.trim());
      for await (const chunk of execution.read()) {
        callbacks.onChunk(terminal.id, chunk);
      }
      callbacks.onExit(terminal.id, resolvedExitCode);
      return { ok: true, terminalId: terminal.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao executar no terminal.";
      callbacks.onChunk(terminal.id, `\n[erro] ${message}\n`);
      callbacks.onExit(terminal.id, 1);
      return { ok: false, terminalId: terminal.id, error: message };
    } finally {
      subscription.dispose();
    }
  }
}

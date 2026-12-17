import type { CommandSummary } from "@remote-code/protocol";
import { z } from "zod";

export const DEFAULT_ALLOWED_COMMANDS = [
  "workbench.action.files.saveAll",
  "workbench.action.tasks.runTask",
  "workbench.action.tasks.build",
  "workbench.action.tasks.test",
  "git.pull",
  "git.push",
  "git.sync",
  "workbench.action.quickOpen",
] as const;

export const DEFAULT_CONFIRM_COMMANDS = [
  "git.push",
  "git.clean",
  "workbench.action.tasks.terminate",
] as const;

export const CommandAllowlistConfigSchema = z.object({
  allowedCommands: z.array(z.string().min(1)),
  confirmCommands: z.array(z.string().min(1)),
});

export interface CommandHost {
  getCommands: () => Promise<string[]>;
  executeCommand: (commandId: string, ...args: unknown[]) => Promise<unknown>;
  getConfig: () => {
    allowedCommands?: unknown;
    confirmCommands?: unknown;
  };
}

export interface CommandExecutionResult {
  commandId: string;
  ok: boolean;
  output?: string;
  error?: string;
}

const KNOWN_COMMAND_TITLES: Record<string, { title: string; category: string }> = {
  "workbench.action.files.saveAll": { title: "Salvar todos os arquivos", category: "Arquivo" },
  "workbench.action.tasks.runTask": { title: "Executar tarefa", category: "Tarefas" },
  "workbench.action.tasks.build": { title: "Executar build", category: "Tarefas" },
  "workbench.action.tasks.test": { title: "Executar testes", category: "Tarefas" },
  "workbench.action.tasks.terminate": { title: "Encerrar tarefa", category: "Tarefas" },
  "git.pull": { title: "Git: Pull", category: "Git" },
  "git.push": { title: "Git: Push", category: "Git" },
  "git.sync": { title: "Git: Sincronizar", category: "Git" },
  "git.clean": { title: "Git: Descartar alterações", category: "Git" },
  "workbench.action.quickOpen": { title: "Abrir arquivo rápido", category: "Navegação" },
};

function formatCommandTitle(id: string): { title: string; category?: string } {
  const known = KNOWN_COMMAND_TITLES[id];
  if (known) {
    return known;
  }
  const parts = id.split(".");
  const last = parts[parts.length - 1] ?? id;
  return {
    title: last,
    ...(parts.length > 1 && parts[0] ? { category: parts[0] } : {}),
  };
}

export class CommandRunner {
  private readonly host: CommandHost;

  constructor(host: CommandHost) {
    this.host = host;
  }

  private resolveConfig(): { allowed: Set<string>; confirm: Set<string> } {
    const raw = this.host.getConfig();
    const parsed = CommandAllowlistConfigSchema.safeParse({
      allowedCommands: Array.isArray(raw.allowedCommands)
        ? raw.allowedCommands
        : [...DEFAULT_ALLOWED_COMMANDS],
      confirmCommands: Array.isArray(raw.confirmCommands)
        ? raw.confirmCommands
        : [...DEFAULT_CONFIRM_COMMANDS],
    });

    if (!parsed.success) {
      return {
        allowed: new Set(DEFAULT_ALLOWED_COMMANDS),
        confirm: new Set(DEFAULT_CONFIRM_COMMANDS),
      };
    }

    return {
      allowed: new Set(parsed.data.allowedCommands),
      confirm: new Set(parsed.data.confirmCommands),
    };
  }

  async listCommands(query?: string): Promise<CommandSummary[]> {
    const { allowed, confirm } = this.resolveConfig();
    const registered = new Set(await this.host.getCommands());
    const normalizedQuery = query?.trim().toLowerCase() ?? "";

    const results: CommandSummary[] = [];
    for (const id of allowed) {
      if (registered.size > 0 && !registered.has(id)) {
        continue;
      }
      const meta = formatCommandTitle(id);
      const summary: CommandSummary = {
        id,
        title: meta.title,
        ...(meta.category ? { category: meta.category } : {}),
        ...(confirm.has(id) ? { requiresConfirm: true } : {}),
      };

      if (normalizedQuery) {
        const haystack = `${summary.id} ${summary.title} ${summary.category ?? ""}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          continue;
        }
      }
      results.push(summary);
    }

    return results.sort((a, b) => a.title.localeCompare(b.title));
  }

  async runCommand(
    commandId: string,
    args?: unknown[],
    confirmed?: boolean
  ): Promise<CommandExecutionResult> {
    const { allowed, confirm } = this.resolveConfig();

    if (!allowed.has(commandId)) {
      return {
        commandId,
        ok: false,
        error: "Comando não permitido pela allowlist configurada.",
      };
    }

    if (confirm.has(commandId) && !confirmed) {
      return {
        commandId,
        ok: false,
        error: "Confirmação obrigatória para executar este comando sensível.",
      };
    }

    try {
      await this.host.executeCommand(commandId, ...(args ?? []));
      return {
        commandId,
        ok: true,
        output: "Comando executado com sucesso.",
      };
    } catch (err) {
      return {
        commandId,
        ok: false,
        error: err instanceof Error ? err.message : "Falha ao executar comando.",
      };
    }
  }
}

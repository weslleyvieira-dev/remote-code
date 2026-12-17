import type { CommandSummary } from "@remote-code/protocol";
import { z } from "zod";

export const QUICK_SHORTCUTS_STORAGE_KEY = "remoteCode.quickShortcuts.v1";

export const DEFAULT_QUICK_SHORTCUTS: CommandSummary[] = [
  {
    id: "workbench.action.files.saveAll",
    title: "Salvar tudo",
    category: "Arquivo",
  },
  {
    id: "workbench.action.tasks.runTask",
    title: "Rodar task",
    category: "Tarefas",
  },
  {
    id: "git.pull",
    title: "Git: Pull",
    category: "Git",
  },
  {
    id: "workbench.action.quickOpen",
    title: "Abrir arquivo",
    category: "Navegação",
  },
];

const StoredShortcutIdsSchema = z.array(z.string().min(1));

export function loadQuickShortcutIds(storage: Pick<Storage, "getItem"> = localStorage): string[] {
  const raw = storage.getItem(QUICK_SHORTCUTS_STORAGE_KEY);
  if (!raw) {
    return DEFAULT_QUICK_SHORTCUTS.map((s) => s.id);
  }
  try {
    const parsed = StoredShortcutIdsSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return DEFAULT_QUICK_SHORTCUTS.map((s) => s.id);
    }
    return parsed.data;
  } catch {
    return DEFAULT_QUICK_SHORTCUTS.map((s) => s.id);
  }
}

export function saveQuickShortcutIds(
  ids: string[],
  storage: Pick<Storage, "setItem"> = localStorage
): void {
  storage.setItem(QUICK_SHORTCUTS_STORAGE_KEY, JSON.stringify(ids));
}

export function resolveQuickShortcuts(
  shortcutIds: string[],
  availableCommands: CommandSummary[]
): CommandSummary[] {
  const byId = new Map<string, CommandSummary>();
  for (const def of DEFAULT_QUICK_SHORTCUTS) {
    byId.set(def.id, def);
  }
  for (const cmd of availableCommands) {
    byId.set(cmd.id, cmd);
  }

  const resolved: CommandSummary[] = [];
  for (const id of shortcutIds) {
    const item = byId.get(id);
    if (item) {
      resolved.push(item);
    }
  }
  return resolved;
}

export function toggleShortcutId(ids: string[], commandId: string): string[] {
  return ids.includes(commandId) ? ids.filter((id) => id !== commandId) : [...ids, commandId];
}

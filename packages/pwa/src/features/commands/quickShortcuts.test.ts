import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUICK_SHORTCUTS,
  loadQuickShortcutIds,
  resolveQuickShortcuts,
  saveQuickShortcutIds,
  toggleShortcutId,
} from "./quickShortcuts.js";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => {
      map.clear();
    },
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys())[index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("quickShortcuts", () => {
  it("loads defaults when storage is empty or corrupted", () => {
    const storage = createMemoryStorage();
    expect(loadQuickShortcutIds(storage)).toEqual(DEFAULT_QUICK_SHORTCUTS.map((s) => s.id));

    storage.setItem("remoteCode.quickShortcuts.v1", "{bad json");
    expect(loadQuickShortcutIds(storage)).toEqual(DEFAULT_QUICK_SHORTCUTS.map((s) => s.id));
  });

  it("persists, toggles and resolves shortcuts from allowlist", () => {
    const storage = createMemoryStorage();
    const initial = loadQuickShortcutIds(storage);
    const updated = toggleShortcutId(initial, "git.push");
    saveQuickShortcutIds(updated, storage);

    const reloaded = loadQuickShortcutIds(storage);
    expect(reloaded).toContain("git.push");

    const resolved = resolveQuickShortcuts(reloaded, [
      {
        id: "git.push",
        title: "Git: Push",
        category: "Git",
        requiresConfirm: true,
      },
    ]);
    const push = resolved.find((s) => s.id === "git.push");
    expect(push?.requiresConfirm).toBe(true);

    const removed = toggleShortcutId(reloaded, "git.push");
    expect(removed).not.toContain("git.push");
  });
});

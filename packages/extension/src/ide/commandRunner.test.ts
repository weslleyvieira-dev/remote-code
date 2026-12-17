import { describe, expect, it, vi } from "vitest";
import { CommandRunner, type CommandHost } from "./commandRunner.js";

function createMockHost(overrides?: Partial<CommandHost>): {
  host: CommandHost;
  executeSpy: ReturnType<typeof vi.fn>;
} {
  const executeSpy = vi.fn().mockResolvedValue(undefined);
  const host: CommandHost = {
    getCommands: () =>
      Promise.resolve([
        "workbench.action.files.saveAll",
        "git.push",
        "workbench.action.terminal.kill",
      ]),
    executeCommand: executeSpy,
    getConfig: () => ({
      allowedCommands: ["workbench.action.files.saveAll", "git.push"],
      confirmCommands: ["git.push"],
    }),
    ...overrides,
  };
  return { host, executeSpy };
}

describe("CommandRunner", () => {
  it("lists only allowlisted commands and filters by query", async () => {
    const { host } = createMockHost();
    const runner = new CommandRunner(host);

    const all = await runner.listCommands();
    expect(all.map((c) => c.id)).toEqual(["git.push", "workbench.action.files.saveAll"]);
    expect(all.find((c) => c.id === "git.push")?.requiresConfirm).toBe(true);

    const filtered = await runner.listCommands("salvar");
    expect(filtered.map((c) => c.id)).toEqual(["workbench.action.files.saveAll"]);
  });

  it("blocks commands outside the allowlist", async () => {
    const { host, executeSpy } = createMockHost();
    const runner = new CommandRunner(host);

    const res = await runner.runCommand("workbench.action.terminal.kill");
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/allowlist/i);
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it("requires confirmation for sensitive commands", async () => {
    const { host, executeSpy } = createMockHost();
    const runner = new CommandRunner(host);

    const unconfirmed = await runner.runCommand("git.push", [], false);
    expect(unconfirmed.ok).toBe(false);
    expect(unconfirmed.error).toMatch(/Confirmação/i);
    expect(executeSpy).not.toHaveBeenCalled();

    const confirmed = await runner.runCommand("git.push", [], true);
    expect(confirmed.ok).toBe(true);
    expect(executeSpy).toHaveBeenCalledWith("git.push");
  });
});

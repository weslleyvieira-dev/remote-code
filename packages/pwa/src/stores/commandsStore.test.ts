import { PROTOCOL_VERSION, type ClientToIdeMessage } from "@remote-code/protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCommandsStore } from "./commandsStore.js";
import { useConnectionStore } from "./connectionStore.js";

describe("commandsStore", () => {
  beforeEach(() => {
    useCommandsStore.getState().reset();
  });

  it("fetches and stores allowlisted commands and execution results", async () => {
    const sent: ClientToIdeMessage[] = [];
    const spy = vi.spyOn(useConnectionStore.getState(), "sendMessage").mockImplementation((msg) => {
      sent.push(msg);
      return Promise.resolve(true);
    });

    await useCommandsStore.getState().fetchCommands("git");
    expect(useCommandsStore.getState().isLoading).toBe(true);

    useCommandsStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "COMMANDS_PAYLOAD",
      commands: [
        {
          id: "git.push",
          title: "Git: Push",
          category: "Git",
          requiresConfirm: true,
        },
      ],
    });
    expect(useCommandsStore.getState().isLoading).toBe(false);
    expect(useCommandsStore.getState().commands).toHaveLength(1);

    await useCommandsStore.getState().runCommand("git.push", true);
    expect(useCommandsStore.getState().runningCommandId).toBe("git.push");

    useCommandsStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "COMMAND_RESULT",
      commandId: "git.push",
      ok: true,
      output: "Comando executado com sucesso.",
    });

    expect(useCommandsStore.getState().runningCommandId).toBeUndefined();
    expect(useCommandsStore.getState().lastResult).toEqual({
      commandId: "git.push",
      ok: true,
      output: "Comando executado com sucesso.",
      error: undefined,
    });

    expect(sent).toMatchObject([
      { type: "LIST_COMMANDS", query: "git" },
      { type: "RUN_COMMAND", commandId: "git.push", confirmed: true },
    ]);

    spy.mockRestore();
  });

  it("sends TERMINAL_SEND and buffers TERMINAL_OUTPUT", async () => {
    const sent: ClientToIdeMessage[] = [];
    const spy = vi.spyOn(useConnectionStore.getState(), "sendMessage").mockImplementation((msg) => {
      sent.push(msg);
      return Promise.resolve(true);
    });

    const ok = await useCommandsStore.getState().sendTerminalCommand("git status");
    expect(ok).toBe(true);
    expect(useCommandsStore.getState().isRunningTerminal).toBe(true);

    useCommandsStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "TERMINAL_OUTPUT",
      terminalId: "term-1",
      chunk: "On branch main\n",
      exitCode: 0,
    });

    const state = useCommandsStore.getState();
    expect(state.isRunningTerminal).toBe(false);
    expect(state.terminalExitCode).toBe(0);
    expect(state.terminalChunks.join("")).toContain("On branch main");
    expect(sent[0]).toMatchObject({
      type: "TERMINAL_SEND",
      command: "git status",
    });

    spy.mockRestore();
  });
});

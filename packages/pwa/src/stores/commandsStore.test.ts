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
});

import {
  PROTOCOL_VERSION,
  type CommandSummary,
  type IdeToClientMessage,
} from "@remote-code/protocol";
import { create } from "zustand";
import { useConnectionStore } from "./connectionStore.js";

export interface CommandResultState {
  commandId: string;
  ok: boolean;
  output?: string | undefined;
  error?: string | undefined;
}

export interface CommandsState {
  commands: CommandSummary[];
  isLoading: boolean;
  runningCommandId: string | undefined;
  lastResult: CommandResultState | undefined;
  terminalChunks: string[];
  terminalExitCode: number | undefined;
  isRunningTerminal: boolean;
  activeTerminalId: string | undefined;

  handleIdeMessage: (message: IdeToClientMessage) => void;
  fetchCommands: (query?: string) => Promise<boolean>;
  runCommand: (commandId: string, confirmed?: boolean) => Promise<boolean>;
  sendTerminalCommand: (command: string) => Promise<boolean>;
  clearTerminal: () => void;
  clearResult: () => void;
  reset: () => void;
}

const initialState = {
  commands: [] as CommandSummary[],
  isLoading: false,
  runningCommandId: undefined,
  lastResult: undefined,
  terminalChunks: [] as string[],
  terminalExitCode: undefined,
  isRunningTerminal: false,
  activeTerminalId: undefined,
};

export const useCommandsStore = create<CommandsState>((set) => ({
  ...initialState,

  handleIdeMessage: (message) => {
    switch (message.type) {
      case "COMMANDS_PAYLOAD": {
        set({
          commands: message.commands,
          isLoading: false,
        });
        break;
      }

      case "COMMAND_RESULT": {
        set({
          runningCommandId: undefined,
          lastResult: {
            commandId: message.commandId,
            ok: message.ok,
            output: message.output,
            error: message.error,
          },
        });
        break;
      }

      case "TERMINAL_OUTPUT": {
        set((state) => ({
          activeTerminalId: message.terminalId,
          terminalChunks: [...state.terminalChunks, message.chunk].slice(-500),
          ...(message.exitCode !== undefined
            ? {
                terminalExitCode: message.exitCode,
                isRunningTerminal: false,
              }
            : {}),
        }));
        break;
      }

      case "ERROR": {
        set({
          isLoading: false,
          runningCommandId: undefined,
          isRunningTerminal: false,
        });
        break;
      }

      default:
        break;
    }
  },

  fetchCommands: async (query) => {
    set({ isLoading: true });
    const trimmed = query?.trim();
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "LIST_COMMANDS",
      ...(trimmed ? { query: trimmed } : {}),
    });
    if (!sent) {
      set({ isLoading: false });
    }
    return sent;
  },

  runCommand: async (commandId, confirmed) => {
    set({ runningCommandId: commandId, lastResult: undefined });
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "RUN_COMMAND",
      commandId,
      ...(confirmed !== undefined ? { confirmed } : {}),
    });
    if (!sent) {
      set({ runningCommandId: undefined });
    }
    return sent;
  },

  sendTerminalCommand: async (command) => {
    const trimmed = command.trim();
    if (!trimmed) {
      return false;
    }
    set((state) => ({
      isRunningTerminal: true,
      terminalExitCode: undefined,
      terminalChunks: [...state.terminalChunks, `$ ${trimmed}\n`].slice(-500),
    }));
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "TERMINAL_SEND",
      command: trimmed,
    });
    if (!sent) {
      set({ isRunningTerminal: false });
    }
    return sent;
  },

  clearTerminal: () => {
    set({
      terminalChunks: [],
      terminalExitCode: undefined,
      isRunningTerminal: false,
    });
  },

  clearResult: () => {
    set({ lastResult: undefined });
  },

  reset: () => {
    set(initialState);
  },
}));

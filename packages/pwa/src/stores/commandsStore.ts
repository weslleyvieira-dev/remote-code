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

  handleIdeMessage: (message: IdeToClientMessage) => void;
  fetchCommands: (query?: string) => Promise<boolean>;
  runCommand: (commandId: string, confirmed?: boolean) => Promise<boolean>;
  clearResult: () => void;
  reset: () => void;
}

const initialState = {
  commands: [] as CommandSummary[],
  isLoading: false,
  runningCommandId: undefined,
  lastResult: undefined,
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

      case "ERROR": {
        set({
          isLoading: false,
          runningCommandId: undefined,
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

  clearResult: () => {
    set({ lastResult: undefined });
  },

  reset: () => {
    set(initialState);
  },
}));

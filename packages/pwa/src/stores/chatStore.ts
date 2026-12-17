import {
  PROTOCOL_VERSION,
  type AgentCapabilities,
  type AgentInfo,
  type AttachmentImage,
  type ChatMessage,
  type IdeToClientMessage,
} from "@remote-code/protocol";
import { create } from "zustand";
import { useConnectionStore } from "./connectionStore.js";

export type ProgressStatus = "idle" | "thinking" | "running_tool" | "waiting_approval" | "error";

export interface ChatState {
  activeAgentId: string | undefined;
  activeSessionId: string | undefined;
  busy: boolean;
  agents: AgentInfo[];
  capabilitiesByAgent: Record<string, AgentCapabilities>;
  messages: ChatMessage[];
  progressStatus: ProgressStatus;
  progressDetail: string | undefined;
  lastError: string | undefined;
  isSending: boolean;

  handleIdeMessage: (message: IdeToClientMessage) => void;
  sendPrompt: (text: string, images?: AttachmentImage[]) => Promise<boolean>;
  stopGeneration: () => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
}

const initialState = {
  activeAgentId: undefined,
  activeSessionId: undefined,
  busy: false,
  agents: [] as AgentInfo[],
  capabilitiesByAgent: {} as Record<string, AgentCapabilities>,
  messages: [] as ChatMessage[],
  progressStatus: "idle" as ProgressStatus,
  progressDetail: undefined,
  lastError: undefined,
  isSending: false,
};

function mergeCapabilities(
  existing: Record<string, AgentCapabilities>,
  agents: AgentInfo[]
): Record<string, AgentCapabilities> {
  const next = { ...existing };
  for (const agent of agents) {
    next[agent.id] = agent.capabilities;
  }
  return next;
}

function upsertMessage(messages: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const index = messages.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [...messages, incoming];
  }
  const updated = [...messages];
  updated[index] = incoming;
  return updated;
}

export function selectActiveCapabilities(
  state: Pick<ChatState, "activeAgentId" | "agents" | "capabilitiesByAgent">
): AgentCapabilities | undefined {
  if (state.activeAgentId && state.capabilitiesByAgent[state.activeAgentId]) {
    return state.capabilitiesByAgent[state.activeAgentId];
  }
  const firstAgent = state.agents[0];
  if (!firstAgent) {
    return undefined;
  }
  return state.capabilitiesByAgent[firstAgent.id] ?? firstAgent.capabilities;
}

export const useChatStore = create<ChatState>((set, get) => ({
  ...initialState,

  handleIdeMessage: (message) => {
    switch (message.type) {
      case "INIT_STATE": {
        set({
          activeAgentId: message.activeAgentId,
          activeSessionId: message.activeSessionId,
          busy: message.busy,
          agents: message.agents,
          capabilitiesByAgent: mergeCapabilities({}, message.agents),
          messages: message.messages,
          progressStatus: message.busy ? "thinking" : "idle",
          progressDetail: undefined,
          lastError: undefined,
          isSending: false,
        });
        break;
      }

      case "STATE_UPDATE": {
        set((state) => {
          const nextBusy = message.busy ?? state.busy;
          return {
            activeAgentId: message.activeAgentId ?? state.activeAgentId,
            activeSessionId: message.activeSessionId ?? state.activeSessionId,
            busy: nextBusy,
            progressStatus: nextBusy ? state.progressStatus : "idle",
            progressDetail: nextBusy ? state.progressDetail : undefined,
          };
        });
        break;
      }

      case "AGENTS_UPDATE": {
        set((state) => ({
          agents: message.agents,
          capabilitiesByAgent: mergeCapabilities(state.capabilitiesByAgent, message.agents),
        }));
        break;
      }

      case "CAPABILITIES": {
        set((state) => ({
          capabilitiesByAgent: {
            ...state.capabilitiesByAgent,
            [message.agentId]: message.capabilities,
          },
        }));
        break;
      }

      case "CHAT_MESSAGE": {
        set((state) => ({
          messages: upsertMessage(state.messages, message.message),
        }));
        break;
      }

      case "AGENT_PROGRESS": {
        set((state) => ({
          progressStatus: message.status,
          progressDetail: message.detail,
          busy: message.status === "idle" ? false : state.busy,
        }));
        break;
      }

      case "PROMPT_RESULT": {
        set((state) => ({
          isSending: false,
          activeSessionId: message.sessionId ?? state.activeSessionId,
          busy: message.ok ? state.busy : false,
          lastError: message.ok ? state.lastError : (message.error ?? "Falha ao enviar prompt."),
        }));
        break;
      }

      case "ERROR": {
        set((state) => ({
          lastError: message.message,
          busy: message.recoverable === false ? false : state.busy,
          isSending: message.recoverable === false ? false : state.isSending,
        }));
        break;
      }

      default:
        break;
    }
  },

  sendPrompt: async (text, images) => {
    const trimmed = text.trim();
    const hasImages = Boolean(images && images.length > 0);
    if (!trimmed && !hasImages) {
      return false;
    }

    const { activeSessionId } = get();
    const id = `msg-${crypto.randomUUID()}`;
    const optimisticMessage: ChatMessage = {
      id,
      sessionId: activeSessionId ?? "pending",
      role: "user",
      content: trimmed || "(imagem anexada)",
      createdAt: new Date().toISOString(),
      status: "done",
    };

    set((state) => ({
      messages: [...state.messages, optimisticMessage],
      isSending: true,
      lastError: undefined,
    }));

    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "SEND_PROMPT",
      id,
      text: trimmed,
      ...(hasImages ? { images } : {}),
      ...(activeSessionId ? { sessionId: activeSessionId } : {}),
    });

    if (!sent) {
      set({ isSending: false });
    }
    return sent;
  },

  stopGeneration: async () => {
    const { activeSessionId } = get();
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "STOP",
      ...(activeSessionId ? { sessionId: activeSessionId } : {}),
    });
  },

  clearError: () => {
    set({ lastError: undefined });
  },

  reset: () => {
    set(initialState);
  },
}));

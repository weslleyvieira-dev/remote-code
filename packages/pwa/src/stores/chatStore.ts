import {
  PROTOCOL_VERSION,
  type AgentCapabilities,
  type AgentInfo,
  type AttachmentImage,
  type ChatMessage,
  type IdeToClientMessage,
  type InteractionOption,
  type ModeOption,
  type ModelOption,
  type SessionSummary,
} from "@remote-code/protocol";
import { create } from "zustand";
import { useConnectionStore } from "./connectionStore.js";

export type ProgressStatus = "idle" | "thinking" | "running_tool" | "waiting_approval" | "error";

export interface PendingInteraction {
  interactionId: string;
  sessionId: string;
  kind: "approval" | "question" | "permission";
  title: string;
  detail?: string | undefined;
  options?: InteractionOption[] | undefined;
}

export interface ChatState {
  activeAgentId: string | undefined;
  activeSessionId: string | undefined;
  activeModeId: string | undefined;
  activeModelId: string | undefined;
  busy: boolean;
  agents: AgentInfo[];
  capabilitiesByAgent: Record<string, AgentCapabilities>;
  modes: ModeOption[];
  models: ModelOption[];
  sessions: SessionSummary[];
  pendingInteractions: PendingInteraction[];
  isLoadingModes: boolean;
  isLoadingModels: boolean;
  isLoadingSessions: boolean;
  messages: ChatMessage[];
  progressStatus: ProgressStatus;
  progressDetail: string | undefined;
  lastError: string | undefined;
  isSending: boolean;

  handleIdeMessage: (message: IdeToClientMessage) => void;
  sendPrompt: (text: string, images?: AttachmentImage[]) => Promise<boolean>;
  stopGeneration: () => Promise<boolean>;
  fetchModes: () => Promise<boolean>;
  selectMode: (modeId: string) => Promise<boolean>;
  fetchModels: () => Promise<boolean>;
  selectModel: (modelId: string) => Promise<boolean>;
  fetchSessions: () => Promise<boolean>;
  loadSession: (sessionId: string) => Promise<boolean>;
  newSession: () => Promise<boolean>;
  resetToLiveSession: () => Promise<boolean>;
  respondInteraction: (
    interactionId: string,
    decision: "approve" | "reject" | "option" | "text",
    extra?: { optionId?: string; text?: string }
  ) => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
}

const initialState = {
  activeAgentId: undefined,
  activeSessionId: undefined,
  activeModeId: undefined,
  activeModelId: undefined,
  busy: false,
  agents: [] as AgentInfo[],
  capabilitiesByAgent: {} as Record<string, AgentCapabilities>,
  modes: [] as ModeOption[],
  models: [] as ModelOption[],
  sessions: [] as SessionSummary[],
  pendingInteractions: [] as PendingInteraction[],
  isLoadingModes: false,
  isLoadingModels: false,
  isLoadingSessions: false,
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
          activeModeId: message.activeModeId,
          activeModelId: message.activeModelId,
          busy: message.busy,
          agents: message.agents,
          capabilitiesByAgent: mergeCapabilities({}, message.agents),
          modes: [],
          models: [],
          sessions: [],
          pendingInteractions: [],
          isLoadingModes: false,
          isLoadingModels: false,
          isLoadingSessions: false,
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
            activeModeId: message.activeModeId ?? state.activeModeId,
            activeModelId: message.activeModelId ?? state.activeModelId,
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

      case "MODES_PAYLOAD": {
        set((state) => ({
          modes: message.modes,
          activeModeId: message.activeModeId ?? state.activeModeId,
          isLoadingModes: false,
        }));
        break;
      }

      case "MODELS_PAYLOAD": {
        set((state) => ({
          models: message.models,
          activeModelId: message.activeModelId ?? state.activeModelId,
          isLoadingModels: false,
        }));
        break;
      }

      case "SESSIONS_PAYLOAD": {
        set((state) => ({
          sessions: message.sessions,
          activeSessionId: message.activeSessionId ?? state.activeSessionId,
          isLoadingSessions: false,
        }));
        break;
      }

      case "INTERACTION_REQUEST": {
        const incoming: PendingInteraction = {
          interactionId: message.interactionId,
          sessionId: message.sessionId,
          kind: message.kind,
          title: message.title,
          detail: message.detail,
          options: message.options,
        };
        set((state) => {
          const exists = state.pendingInteractions.some(
            (item) => item.interactionId === incoming.interactionId
          );
          const next = exists
            ? state.pendingInteractions.map((item) =>
                item.interactionId === incoming.interactionId ? incoming : item
              )
            : [...state.pendingInteractions, incoming];
          return { pendingInteractions: next };
        });
        break;
      }

      case "INTERACTION_RESOLVED": {
        set((state) => ({
          pendingInteractions: state.pendingInteractions.filter(
            (item) => item.interactionId !== message.interactionId
          ),
        }));
        break;
      }

      case "ERROR": {
        set((state) => ({
          lastError: message.message,
          isLoadingModes: false,
          isLoadingModels: false,
          isLoadingSessions: false,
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

    const { activeSessionId, activeModeId, activeModelId } = get();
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
      ...(activeModeId ? { modeId: activeModeId } : {}),
      ...(activeModelId ? { modelId: activeModelId } : {}),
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

  fetchModes: async () => {
    set({ isLoadingModes: true });
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "LIST_MODES",
    });
    if (!sent) {
      set({ isLoadingModes: false });
    }
    return sent;
  },

  selectMode: async (modeId) => {
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "SET_MODE",
      modeId,
    });
  },

  fetchModels: async () => {
    set({ isLoadingModels: true });
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "LIST_MODELS",
    });
    if (!sent) {
      set({ isLoadingModels: false });
    }
    return sent;
  },

  selectModel: async (modelId) => {
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "SET_MODEL",
      modelId,
    });
  },

  fetchSessions: async () => {
    set({ isLoadingSessions: true });
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "GET_SESSIONS",
    });
    if (!sent) {
      set({ isLoadingSessions: false });
    }
    return sent;
  },

  loadSession: async (sessionId) => {
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "LOAD_SESSION",
      sessionId,
    });
  },

  newSession: async () => {
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "NEW_SESSION",
    });
  },

  resetToLiveSession: async () => {
    return useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "RESET_TO_LIVE_SESSION",
    });
  },

  respondInteraction: async (interactionId, decision, extra) => {
    const sent = await useConnectionStore.getState().sendMessage({
      v: PROTOCOL_VERSION,
      type: "INTERACTION_RESPONSE",
      interactionId,
      decision,
      ...(extra?.optionId ? { optionId: extra.optionId } : {}),
      ...(extra?.text !== undefined ? { text: extra.text } : {}),
    });
    if (sent) {
      set((state) => ({
        pendingInteractions: state.pendingInteractions.filter(
          (item) => item.interactionId !== interactionId
        ),
      }));
    }
    return sent;
  },

  clearError: () => {
    set({ lastError: undefined });
  },

  reset: () => {
    set(initialState);
  },
}));

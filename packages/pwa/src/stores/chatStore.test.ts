import {
  PROTOCOL_VERSION,
  type AgentCapabilities,
  type ClientToIdeMessage,
} from "@remote-code/protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { selectActiveCapabilities, useChatStore } from "./chatStore.js";
import { useConnectionStore } from "./connectionStore.js";

const baseCapabilities: AgentCapabilities = {
  sendPrompt: true,
  stopGeneration: true,
  attachImages: false,
  listModes: false,
  setMode: false,
  listModels: true,
  setModel: false,
  listSessions: true,
  loadSession: true,
  newSession: true,
  userInteractions: true,
  vscodeCommands: true,
  terminal: true,
};

describe("chatStore", () => {
  beforeEach(() => {
    useChatStore.getState().reset();
  });

  it("handles INIT_STATE and exposes active agent capabilities", () => {
    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "INIT_STATE",
      activeAgentId: "antigravity",
      activeSessionId: "sess-1",
      busy: true,
      agents: [
        {
          id: "antigravity",
          name: "Antigravity",
          detected: true,
          active: true,
          capabilities: baseCapabilities,
        },
      ],
      messages: [
        {
          id: "m1",
          sessionId: "sess-1",
          role: "assistant",
          content: "Olá!",
          createdAt: "2026-12-17T12:00:00.000Z",
          status: "done",
        },
      ],
    });

    const state = useChatStore.getState();
    expect(state.activeSessionId).toBe("sess-1");
    expect(state.busy).toBe(true);
    expect(state.progressStatus).toBe("thinking");
    expect(state.messages).toHaveLength(1);
    expect(selectActiveCapabilities(state)).toEqual(baseCapabilities);
  });

  it("upserts streaming CHAT_MESSAGE updates by id", () => {
    const store = useChatStore.getState();
    store.handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "CHAT_MESSAGE",
      message: {
        id: "stream-1",
        sessionId: "sess-1",
        role: "assistant",
        content: "Parcial",
        createdAt: "2026-12-17T12:00:01.000Z",
        status: "streaming",
      },
    });

    expect(useChatStore.getState().messages).toHaveLength(1);
    expect(useChatStore.getState().messages[0]?.status).toBe("streaming");

    store.handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "CHAT_MESSAGE",
      message: {
        id: "stream-1",
        sessionId: "sess-1",
        role: "assistant",
        content: "Parcial completo",
        createdAt: "2026-12-17T12:00:01.000Z",
        status: "done",
      },
    });

    const messages = useChatStore.getState().messages;
    expect(messages).toHaveLength(1);
    expect(messages[0]?.content).toBe("Parcial completo");
    expect(messages[0]?.status).toBe("done");
  });

  it("updates progress and handles failed PROMPT_RESULT", () => {
    const store = useChatStore.getState();
    store.handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "STATE_UPDATE",
      busy: true,
    });
    store.handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "AGENT_PROGRESS",
      sessionId: "sess-1",
      status: "running_tool",
      detail: "Lendo arquivo",
    });

    expect(useChatStore.getState().progressStatus).toBe("running_tool");
    expect(useChatStore.getState().progressDetail).toBe("Lendo arquivo");

    store.handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "PROMPT_RESULT",
      ok: false,
      error: "Agente ocupado",
    });

    expect(useChatStore.getState().lastError).toBe("Agente ocupado");
    expect(useChatStore.getState().busy).toBe(false);
  });

  it("sends SEND_PROMPT and STOP via connectionStore", async () => {
    const sent: ClientToIdeMessage[] = [];
    const spy = vi.spyOn(useConnectionStore.getState(), "sendMessage").mockImplementation((msg) => {
      sent.push(msg);
      return Promise.resolve(true);
    });

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "STATE_UPDATE",
      activeSessionId: "sess-9",
      busy: true,
    });

    const okPrompt = await useChatStore.getState().sendPrompt("Oi", [
      {
        id: "img-1",
        mimeType: "image/png",
        dataBase64: "AQID",
        name: "print.png",
      },
    ]);
    expect(okPrompt).toBe(true);
    expect(useChatStore.getState().messages).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      type: "SEND_PROMPT",
      text: "Oi",
      sessionId: "sess-9",
      images: [{ id: "img-1", mimeType: "image/png" }],
    });

    const okStop = await useChatStore.getState().stopGeneration();
    expect(okStop).toBe(true);
    expect(sent[1]).toMatchObject({
      type: "STOP",
      sessionId: "sess-9",
    });

    spy.mockRestore();
  });

  it("handles modes and models payloads and sends list/set messages", async () => {
    const sent: ClientToIdeMessage[] = [];
    const spy = vi.spyOn(useConnectionStore.getState(), "sendMessage").mockImplementation((msg) => {
      sent.push(msg);
      return Promise.resolve(true);
    });

    await useChatStore.getState().fetchModes();
    expect(useChatStore.getState().isLoadingModes).toBe(true);

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "MODES_PAYLOAD",
      modes: [{ id: "code", label: "Code", description: "Edita código" }],
      activeModeId: "code",
    });
    expect(useChatStore.getState().isLoadingModes).toBe(false);
    expect(useChatStore.getState().activeModeId).toBe("code");
    expect(useChatStore.getState().modes).toHaveLength(1);

    await useChatStore.getState().fetchModels();
    expect(useChatStore.getState().isLoadingModels).toBe(true);

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "MODELS_PAYLOAD",
      models: [{ id: "gemini-2.5", label: "Gemini 2.5", provider: "Google" }],
      activeModelId: "gemini-2.5",
    });
    expect(useChatStore.getState().isLoadingModels).toBe(false);
    expect(useChatStore.getState().activeModelId).toBe("gemini-2.5");
    expect(useChatStore.getState().models).toHaveLength(1);

    await useChatStore.getState().selectMode("ask");
    await useChatStore.getState().selectModel("gemini-pro");

    expect(sent).toMatchObject([
      { type: "LIST_MODES" },
      { type: "LIST_MODELS" },
      { type: "SET_MODE", modeId: "ask" },
      { type: "SET_MODEL", modelId: "gemini-pro" },
    ]);

    spy.mockRestore();
  });

  it("handles sessions and interaction requests/responses", async () => {
    const sent: ClientToIdeMessage[] = [];
    const spy = vi.spyOn(useConnectionStore.getState(), "sendMessage").mockImplementation((msg) => {
      sent.push(msg);
      return Promise.resolve(true);
    });

    await useChatStore.getState().fetchSessions();
    expect(useChatStore.getState().isLoadingSessions).toBe(true);

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "SESSIONS_PAYLOAD",
      sessions: [
        {
          id: "sess-1",
          title: "Refatoração",
          updatedAt: "2026-12-17T12:00:00.000Z",
          messageCount: 4,
        },
      ],
      activeSessionId: "sess-1",
    });
    expect(useChatStore.getState().isLoadingSessions).toBe(false);
    expect(useChatStore.getState().sessions).toHaveLength(1);

    await useChatStore.getState().loadSession("sess-1");
    await useChatStore.getState().newSession();
    await useChatStore.getState().resetToLiveSession();

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "INTERACTION_REQUEST",
      interactionId: "int-1",
      sessionId: "sess-1",
      kind: "approval",
      title: "Aplicar alterações?",
      detail: "3 arquivos modificados",
    });
    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "INTERACTION_REQUEST",
      interactionId: "int-2",
      sessionId: "sess-1",
      kind: "permission",
      title: "Executar teste?",
    });
    expect(useChatStore.getState().pendingInteractions).toHaveLength(2);

    useChatStore.getState().handleIdeMessage({
      v: PROTOCOL_VERSION,
      type: "INTERACTION_RESOLVED",
      interactionId: "int-2",
      resolution: "cancelled",
    });
    expect(useChatStore.getState().pendingInteractions).toHaveLength(1);

    await useChatStore.getState().respondInteraction("int-1", "approve");
    expect(useChatStore.getState().pendingInteractions).toHaveLength(0);

    expect(sent).toMatchObject([
      { type: "GET_SESSIONS" },
      { type: "LOAD_SESSION", sessionId: "sess-1" },
      { type: "NEW_SESSION" },
      { type: "RESET_TO_LIVE_SESSION" },
      {
        type: "INTERACTION_RESPONSE",
        interactionId: "int-1",
        decision: "approve",
      },
    ]);

    spy.mockRestore();
  });
});

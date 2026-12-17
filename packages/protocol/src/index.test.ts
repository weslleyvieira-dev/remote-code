import { describe, expect, it } from "vitest";
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  parseIdeMessage,
  parseProtocolMessage,
} from "./index.js";

const sampleCapabilities = {
  sendPrompt: true,
  attachImages: false,
  stopGeneration: true,
  listSessions: true,
  loadSession: true,
  newSession: true,
  listModes: false,
  setMode: false,
  listModels: true,
  setModel: false,
  userInteractions: true,
  vscodeCommands: true,
  terminal: true,
};

describe("protocol v1", () => {
  it("accepts all valid Client -> IDE messages", () => {
    const messages = [
      {
        v: PROTOCOL_VERSION,
        type: "SEND_PROMPT",
        text: "Explique este arquivo",
        images: [
          {
            id: "img-1",
            mimeType: "image/png",
            dataBase64: "iVBORw0KGgo=",
            name: "screenshot.png",
          },
        ],
        modeId: "planning",
        modelId: "gemini-pro",
        sessionId: "sess-1",
      },
      { v: PROTOCOL_VERSION, type: "STOP", sessionId: "sess-1" },
      { v: PROTOCOL_VERSION, type: "LIST_MODES" },
      { v: PROTOCOL_VERSION, type: "SET_MODE", modeId: "fast" },
      { v: PROTOCOL_VERSION, type: "LIST_MODELS" },
      { v: PROTOCOL_VERSION, type: "SET_MODEL", modelId: "gemini-flash" },
      { v: PROTOCOL_VERSION, type: "GET_SESSIONS" },
      { v: PROTOCOL_VERSION, type: "LOAD_SESSION", sessionId: "sess-1" },
      { v: PROTOCOL_VERSION, type: "NEW_SESSION" },
      { v: PROTOCOL_VERSION, type: "RESET_TO_LIVE_SESSION" },
      {
        v: PROTOCOL_VERSION,
        type: "INTERACTION_RESPONSE",
        interactionId: "int-1",
        decision: "approve",
      },
      { v: PROTOCOL_VERSION, type: "LIST_COMMANDS", query: "save" },
      {
        v: PROTOCOL_VERSION,
        type: "RUN_COMMAND",
        commandId: "workbench.action.files.saveAll",
        confirmed: true,
      },
      { v: PROTOCOL_VERSION, type: "TERMINAL_SEND", command: "pnpm test" },
      { v: PROTOCOL_VERSION, type: "PING", ts: 1700000000 },
    ];

    for (const msg of messages) {
      expect(parseClientMessage(msg).success).toBe(true);
      expect(parseProtocolMessage(msg).success).toBe(true);
    }
  });

  it("accepts all valid IDE -> Client messages", () => {
    const messages = [
      {
        v: PROTOCOL_VERSION,
        type: "INIT_STATE",
        workspace: { name: "remote-code", branch: "main" },
        activeAgentId: "antigravity",
        activeSessionId: "sess-1",
        busy: false,
        agents: [
          {
            id: "antigravity",
            name: "Antigravity",
            detected: true,
            active: true,
            capabilities: sampleCapabilities,
          },
        ],
        messages: [
          {
            id: "msg-1",
            sessionId: "sess-1",
            role: "assistant",
            content: "Pronto!",
            createdAt: "2026-12-17T10:00:00.000Z",
            status: "done",
          },
        ],
      },
      { v: PROTOCOL_VERSION, type: "STATE_UPDATE", busy: true },
      {
        v: PROTOCOL_VERSION,
        type: "AGENTS_UPDATE",
        agents: [
          {
            id: "antigravity",
            name: "Antigravity",
            detected: true,
            active: true,
            capabilities: sampleCapabilities,
          },
        ],
      },
      {
        v: PROTOCOL_VERSION,
        type: "CAPABILITIES",
        agentId: "antigravity",
        capabilities: sampleCapabilities,
      },
      {
        v: PROTOCOL_VERSION,
        type: "CHAT_MESSAGE",
        message: {
          id: "msg-2",
          sessionId: "sess-1",
          role: "thinking",
          content: "Analisando...",
          createdAt: "2026-12-17T10:00:01.000Z",
          status: "streaming",
        },
      },
      {
        v: PROTOCOL_VERSION,
        type: "AGENT_PROGRESS",
        sessionId: "sess-1",
        status: "running_tool",
        detail: "read_file",
      },
      { v: PROTOCOL_VERSION, type: "PROMPT_RESULT", ok: true, sessionId: "sess-1" },
      {
        v: PROTOCOL_VERSION,
        type: "MODES_PAYLOAD",
        modes: [{ id: "planning", label: "Planning" }],
        activeModeId: "planning",
      },
      {
        v: PROTOCOL_VERSION,
        type: "MODELS_PAYLOAD",
        models: [{ id: "gemini-pro", label: "Gemini Pro", provider: "google" }],
        activeModelId: "gemini-pro",
      },
      {
        v: PROTOCOL_VERSION,
        type: "SESSIONS_PAYLOAD",
        sessions: [
          {
            id: "sess-1",
            title: "Sessão atual",
            updatedAt: "2026-12-17T10:00:00.000Z",
            messageCount: 2,
          },
        ],
        activeSessionId: "sess-1",
      },
      {
        v: PROTOCOL_VERSION,
        type: "INTERACTION_REQUEST",
        interactionId: "int-1",
        sessionId: "sess-1",
        kind: "approval",
        title: "Executar comando no terminal?",
        options: [
          { id: "approve", label: "Aprovar", style: "primary" },
          { id: "reject", label: "Rejeitar", style: "danger" },
        ],
      },
      {
        v: PROTOCOL_VERSION,
        type: "INTERACTION_RESOLVED",
        interactionId: "int-1",
        resolution: "approved",
      },
      {
        v: PROTOCOL_VERSION,
        type: "COMMANDS_PAYLOAD",
        commands: [
          {
            id: "workbench.action.files.saveAll",
            title: "Salvar tudo",
            requiresConfirm: false,
          },
        ],
      },
      {
        v: PROTOCOL_VERSION,
        type: "COMMAND_RESULT",
        commandId: "workbench.action.files.saveAll",
        ok: true,
      },
      {
        v: PROTOCOL_VERSION,
        type: "TERMINAL_OUTPUT",
        terminalId: "term-1",
        chunk: "All tests passed\n",
        exitCode: 0,
      },
      {
        v: PROTOCOL_VERSION,
        type: "WORKSPACE_INFO",
        workspace: { name: "remote-code", branch: "main" },
      },
      { v: PROTOCOL_VERSION, type: "PONG", ts: 1700000000 },
      {
        v: PROTOCOL_VERSION,
        type: "ERROR",
        code: "E_UNKNOWN",
        message: "Falha inesperada",
        recoverable: true,
      },
    ];

    for (const msg of messages) {
      expect(parseIdeMessage(msg).success).toBe(true);
      expect(parseProtocolMessage(msg).success).toBe(true);
    }
  });

  it("rejects wrong protocol version and malformed payloads", () => {
    expect(parseProtocolMessage({ v: 2, type: "PING" }).success).toBe(false);
    expect(parseProtocolMessage({ v: 1, type: "UNKNOWN_TYPE" }).success).toBe(false);
    expect(parseClientMessage({ v: 1, type: "PONG" }).success).toBe(false);
    expect(parseIdeMessage({ v: 1, type: "PING" }).success).toBe(false);
    expect(parseClientMessage({ v: 1, type: "SET_MODEL", modelId: "" }).success).toBe(false);
    expect(
      parseClientMessage({
        v: 1,
        type: "SEND_PROMPT",
        text: "oi",
        images: [{ id: "1", mimeType: "image/svg+xml", dataBase64: "abc" }],
      }).success
    ).toBe(false);
  });
});

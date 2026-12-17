import { describe, expect, it, vi } from "vitest";
import { AntigravityAdapter, type AntigravityHost } from "./antigravityAdapter.js";
import type { FetchLike } from "./rpcClient.js";

vi.mock("vscode", () => ({}));

function createMockHost(options?: {
  hasExtension?: boolean;
  commands?: string[];
  fetchImpl?: FetchLike;
}): {
  host: AntigravityHost;
  executed: Array<{ command: string; args: unknown[] }>;
} {
  const executed: Array<{ command: string; args: unknown[] }> = [];
  const commands = options?.commands ?? [
    "antigravity.addContext",
    "antigravity.triggerSend",
    "antigravity.panel.focus",
    "antigravity.startNewConversation",
    "antigravity.openConversation",
    "antigravity.dynamic.interruptAgent",
    "antigravity.acceptAllChanges",
    "antigravity.rejectAllChanges",
  ];

  const host: AntigravityHost = {
    getExtension: (id) =>
      id === "google.google-antigravity" && options?.hasExtension !== false
        ? {
            isActive: true,
            exports: { csrfToken: "csrf-123", port: 43210 },
          }
        : undefined,
    getCommands: () => Promise.resolve(commands),
    executeCommand: <T = unknown>(command: string, ...args: unknown[]) => {
      executed.push({ command, args });
      return Promise.resolve(undefined as T);
    },
    ...(options?.fetchImpl ? { fetch: options.fetchImpl } : {}),
  };

  return { host, executed };
}

describe("AntigravityAdapter", () => {
  it("detects extension and reports accurate capabilities", async () => {
    const missing = createMockHost({ hasExtension: false });
    const missingAdapter = new AntigravityAdapter(missing.host);
    expect(await missingAdapter.detect()).toBe(false);
    expect(missingAdapter.capabilities().sendPrompt).toBe(false);

    const { host } = createMockHost();
    const adapter = new AntigravityAdapter(host);
    expect(await adapter.detect()).toBe(true);
    expect(adapter.capabilities()).toEqual({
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
    });
  });

  it("executes official commands for sendPrompt, stop, loadSession, and newSession", async () => {
    const { host, executed } = createMockHost();
    const adapter = new AntigravityAdapter(host);
    await adapter.detect();

    await adapter.sendPrompt({ text: "Olá Antigravity", sessionId: "sess-1" });
    await adapter.stop();
    await adapter.loadSession("sess-2");
    await adapter.newSession();

    expect(executed).toEqual([
      { command: "antigravity.openConversation", args: ["sess-1"] },
      { command: "antigravity.panel.focus", args: [] },
      { command: "antigravity.addContext", args: ["Olá Antigravity"] },
      { command: "antigravity.triggerSend", args: [] },
      { command: "antigravity.dynamic.interruptAgent", args: [] },
      { command: "antigravity.openConversation", args: ["sess-2"] },
      { command: "antigravity.startNewConversation", args: [] },
    ]);
  });

  it("lists sessions and models via official RPC exports and resolves interactions", async () => {
    const rpcCalls: Array<{ url: string; csrf: string; body: string }> = [];

    const fetchImpl: FetchLike = (url, init) => {
      rpcCalls.push({
        url,
        csrf: init.headers["x-codeium-csrf-token"] ?? "",
        body: init.body,
      });

      if (url.endsWith("/GetAllCascadeTrajectories")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              trajectorySummaries: {
                c1: {
                  cascadeId: "c1",
                  summary: "Refatorar auth",
                  lastModifiedTime: "2026-12-17T10:00:00Z",
                },
                c2: {
                  cascadeId: "c2",
                  summary: "Corrigir testes",
                  lastModifiedTime: "2026-12-17T12:00:00Z",
                },
              },
            }),
        });
      }

      if (url.endsWith("/GetCascadeModelConfigData")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              clientModelConfigs: [
                {
                  label: "Gemini 2.5 Pro",
                  modelOrAlias: { model: "gemini-2.5-pro" },
                },
              ],
            }),
        });
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({}),
      });
    };

    const { host, executed } = createMockHost({ fetchImpl });
    const adapter = new AntigravityAdapter(host);
    await adapter.detect();

    const sessions = await adapter.listSessions();
    expect(sessions).toEqual([
      {
        id: "c2",
        title: "Corrigir testes",
        updatedAt: "2026-12-17T12:00:00Z",
      },
      {
        id: "c1",
        title: "Refatorar auth",
        updatedAt: "2026-12-17T10:00:00Z",
      },
    ]);

    const models = await adapter.listModels();
    expect(models).toEqual({
      models: [{ id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" }],
    });

    await adapter.resolveInteraction({
      interactionId: "changes",
      decision: "approve",
    });
    await adapter.resolveInteraction({
      interactionId: "changes",
      decision: "reject",
    });
    await adapter.resolveInteraction({
      interactionId: "int-99",
      decision: "reply",
      text: "Sim",
    });

    expect(executed).toEqual([
      { command: "antigravity.acceptAllChanges", args: [] },
      { command: "antigravity.rejectAllChanges", args: [] },
    ]);
    expect(rpcCalls[2]?.url).toContain("/HandleCascadeUserInteraction");
    expect(rpcCalls[2]?.csrf).toBe("csrf-123");
  });
});

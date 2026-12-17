import type { AgentCapabilities, ModelOption, SessionSummary } from "@remote-code/protocol";
import * as vscode from "vscode";
import { z } from "zod";
import type { AgentAdapter, InteractionDecisionInput, SendPromptInput } from "../agentAdapter.js";
import {
  antigravityExportsSchema,
  AntigravityRpcClient,
  type AntigravityExports,
  type FetchLike,
} from "./rpcClient.js";

const ANTIGRAVITY_EXTENSION_ID = "google.google-antigravity";

const CMD = {
  addContext: "antigravity.addContext",
  triggerSend: "antigravity.triggerSend",
  panelFocus: "antigravity.panel.focus",
  startNewConversation: "antigravity.startNewConversation",
  openConversation: "antigravity.openConversation",
  interruptAgent: "antigravity.dynamic.interruptAgent",
  acceptAllChanges: "antigravity.acceptAllChanges",
  rejectAllChanges: "antigravity.rejectAllChanges",
} as const;

const trajectorySummarySchema = z.object({
  cascadeId: z.string().min(1).optional(),
  summary: z.string().optional(),
  lastModifiedTime: z.string().optional(),
});

const getAllTrajectoriesResponseSchema = z.object({
  trajectorySummaries: z.record(z.string(), trajectorySummarySchema).optional(),
});

const modelConfigSchema = z.object({
  label: z.string().min(1),
  modelOrAlias: z
    .object({
      model: z.string().min(1).optional(),
      alias: z.string().min(1).optional(),
    })
    .optional(),
});

const getModelConfigResponseSchema = z.object({
  clientModelConfigs: z.array(modelConfigSchema).optional(),
});

const emptyResponseSchema = z.record(z.string(), z.unknown());

export interface AntigravityHost {
  getExtension(id: string): { isActive: boolean; exports: unknown } | undefined;
  getCommands(filterInternal?: boolean): Thenable<string[]>;
  executeCommand<T = unknown>(command: string, ...rest: unknown[]): Thenable<T>;
  fetch?: FetchLike;
}

export function createVsCodeAntigravityHost(): AntigravityHost {
  return {
    getExtension: (id) => vscode.extensions.getExtension(id),
    getCommands: (filterInternal) => vscode.commands.getCommands(filterInternal),
    executeCommand: (command, ...rest) => vscode.commands.executeCommand(command, ...rest),
  };
}

/**
 * Antigravity adapter restricted strictly to official VS Code commands
 * and public exports of `google.google-antigravity`.
 */
export class AntigravityAdapter implements AgentAdapter {
  readonly id = "antigravity";
  readonly name = "Antigravity";

  private detected = false;
  private availableCommands = new Set<string>();
  private readonly rpc: AntigravityRpcClient;

  constructor(private readonly host: AntigravityHost = createVsCodeAntigravityHost()) {
    this.rpc = new AntigravityRpcClient(() => this.readExports(), this.host.fetch);
  }

  async detect(): Promise<boolean> {
    const ext = this.host.getExtension(ANTIGRAVITY_EXTENSION_ID);
    if (!ext) {
      this.detected = false;
      this.availableCommands.clear();
      return false;
    }

    const commands = await this.host.getCommands(true);
    this.availableCommands = new Set(commands.filter((cmd) => cmd.startsWith("antigravity.")));
    this.detected =
      this.availableCommands.has(CMD.addContext) && this.availableCommands.has(CMD.triggerSend);
    return this.detected;
  }

  capabilities(): AgentCapabilities {
    const hasExports = this.readExports() !== null;
    const hasSend =
      this.availableCommands.has(CMD.addContext) && this.availableCommands.has(CMD.triggerSend);

    return {
      sendPrompt: hasSend,
      attachImages: false,
      stopGeneration: this.availableCommands.has(CMD.interruptAgent),
      listSessions: hasExports,
      loadSession: this.availableCommands.has(CMD.openConversation),
      newSession: this.availableCommands.has(CMD.startNewConversation),
      listModes: false,
      setMode: false,
      listModels: hasExports,
      setModel: false,
      userInteractions:
        hasExports ||
        (this.availableCommands.has(CMD.acceptAllChanges) &&
          this.availableCommands.has(CMD.rejectAllChanges)),
      vscodeCommands: true,
      terminal: true,
    };
  }

  async sendPrompt(input: SendPromptInput): Promise<void> {
    if (!this.availableCommands.has(CMD.addContext)) {
      await this.detect();
    }
    if (input.sessionId && this.availableCommands.has(CMD.openConversation)) {
      await this.host.executeCommand(CMD.openConversation, input.sessionId);
    }
    if (this.availableCommands.has(CMD.panelFocus)) {
      await this.host.executeCommand(CMD.panelFocus);
    }
    await this.host.executeCommand(CMD.addContext, input.text);
    await this.host.executeCommand(CMD.triggerSend);
  }

  async stop(): Promise<void> {
    await this.host.executeCommand(CMD.interruptAgent);
  }

  async listSessions(): Promise<SessionSummary[]> {
    const response = await this.rpc.call(
      "GetAllCascadeTrajectories",
      {},
      getAllTrajectoriesResponseSchema
    );

    const summaries = response.trajectorySummaries ?? {};
    return Object.entries(summaries)
      .map(([key, item]) => ({
        id: item.cascadeId ?? key,
        title: item.summary && item.summary.length > 0 ? item.summary : key,
        updatedAt: item.lastModifiedTime ?? new Date(0).toISOString(),
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async loadSession(sessionId: string): Promise<void> {
    await this.host.executeCommand(CMD.openConversation, sessionId);
  }

  async newSession(): Promise<void> {
    await this.host.executeCommand(CMD.startNewConversation);
  }

  async resolveInteraction(input: InteractionDecisionInput): Promise<void> {
    if (input.interactionId === "changes") {
      if (input.decision === "approve") {
        await this.host.executeCommand(CMD.acceptAllChanges);
        return;
      }
      if (input.decision === "reject") {
        await this.host.executeCommand(CMD.rejectAllChanges);
        return;
      }
    }

    await this.rpc.call(
      "HandleCascadeUserInteraction",
      {
        interactionId: input.interactionId,
        decision: input.decision,
        ...(input.optionId ? { optionId: input.optionId } : {}),
        ...(input.text ? { text: input.text } : {}),
      },
      emptyResponseSchema
    );
  }

  async listModels(): Promise<{ models: ModelOption[] }> {
    const response = await this.rpc.call(
      "GetCascadeModelConfigData",
      {},
      getModelConfigResponseSchema
    );

    const configs = response.clientModelConfigs ?? [];
    const models: ModelOption[] = configs.map((cfg) => ({
      id: cfg.modelOrAlias?.model ?? cfg.modelOrAlias?.alias ?? cfg.label,
      label: cfg.label,
    }));

    return { models };
  }

  private readExports(): AntigravityExports | null {
    const ext = this.host.getExtension(ANTIGRAVITY_EXTENSION_ID);
    if (!ext?.exports) {
      return null;
    }
    const parsed = antigravityExportsSchema.safeParse(ext.exports);
    return parsed.success ? parsed.data : null;
  }
}

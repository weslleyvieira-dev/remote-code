import type {
  AgentCapabilities,
  AttachmentImage,
  ModeOption,
  ModelOption,
  SessionSummary,
} from "@remote-code/protocol";

export interface SendPromptInput {
  text: string;
  images?: AttachmentImage[];
  modeId?: string;
  modelId?: string;
  sessionId?: string;
}

export interface InteractionDecisionInput {
  interactionId: string;
  decision: "approve" | "reject" | "reply";
  optionId?: string;
  text?: string;
}

/**
 * Generic adapter contract for AI coding agents inside VS Code.
 * The extension core, relay, and PWA depend only on this interface.
 */
export interface AgentAdapter {
  readonly id: string;
  readonly name: string;

  detect(): Promise<boolean>;
  capabilities(): AgentCapabilities;

  sendPrompt(input: SendPromptInput): Promise<void>;
  stop(sessionId?: string): Promise<void>;

  listSessions(): Promise<SessionSummary[]>;
  loadSession(sessionId: string): Promise<void>;
  newSession(): Promise<void>;

  resolveInteraction(input: InteractionDecisionInput): Promise<void>;

  listModes?(): Promise<{ modes: ModeOption[]; activeModeId?: string }>;
  setMode?(modeId: string): Promise<void>;
  listModels?(): Promise<{ models: ModelOption[]; activeModelId?: string }>;
  setModel?(modelId: string): Promise<void>;
}

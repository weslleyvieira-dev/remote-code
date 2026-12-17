import { z } from "zod";
import {
  AgentCapabilitiesSchema,
  AgentInfoSchema,
  AttachmentImageSchema,
  ChatMessageSchema,
  CommandSummarySchema,
  InteractionOptionSchema,
  ModeOptionSchema,
  ModelOptionSchema,
  NonEmptyStringSchema,
  ProtocolVersionSchema,
  SessionSummarySchema,
  WorkspaceInfoSchema,
} from "./common.js";

function createMessageSchema<TType extends string, TShape extends z.ZodRawShape>(
  type: TType,
  shape: TShape
) {
  return z.object({
    v: ProtocolVersionSchema,
    type: z.literal(type),
    id: NonEmptyStringSchema.optional(),
    ...shape,
  });
}

// Client -> IDE messages
export const SendPromptMessageSchema = createMessageSchema("SEND_PROMPT", {
  text: z.string(),
  images: z.array(AttachmentImageSchema).optional(),
  modeId: NonEmptyStringSchema.optional(),
  modelId: NonEmptyStringSchema.optional(),
  sessionId: NonEmptyStringSchema.optional(),
});

export const StopMessageSchema = createMessageSchema("STOP", {
  sessionId: NonEmptyStringSchema.optional(),
});

export const ListModesMessageSchema = createMessageSchema("LIST_MODES", {});
export const SetModeMessageSchema = createMessageSchema("SET_MODE", {
  modeId: NonEmptyStringSchema,
});

export const ListModelsMessageSchema = createMessageSchema("LIST_MODELS", {});
export const SetModelMessageSchema = createMessageSchema("SET_MODEL", {
  modelId: NonEmptyStringSchema,
});

export const GetSessionsMessageSchema = createMessageSchema("GET_SESSIONS", {});
export const LoadSessionMessageSchema = createMessageSchema("LOAD_SESSION", {
  sessionId: NonEmptyStringSchema,
});
export const NewSessionMessageSchema = createMessageSchema("NEW_SESSION", {});
export const ResetToLiveSessionMessageSchema = createMessageSchema("RESET_TO_LIVE_SESSION", {});

export const InteractionResponseMessageSchema = createMessageSchema("INTERACTION_RESPONSE", {
  interactionId: NonEmptyStringSchema,
  decision: z.enum(["approve", "reject", "option", "text"]),
  optionId: NonEmptyStringSchema.optional(),
  text: z.string().optional(),
});

export const ListCommandsMessageSchema = createMessageSchema("LIST_COMMANDS", {
  query: z.string().optional(),
});
export const RunCommandMessageSchema = createMessageSchema("RUN_COMMAND", {
  commandId: NonEmptyStringSchema,
  args: z.array(z.unknown()).optional(),
  confirmed: z.boolean().optional(),
});

export const TerminalSendMessageSchema = createMessageSchema("TERMINAL_SEND", {
  command: NonEmptyStringSchema,
  terminalId: NonEmptyStringSchema.optional(),
});

export const PingMessageSchema = createMessageSchema("PING", {
  ts: z.number().int().nonnegative().optional(),
});

export const ClientToIdeMessageSchema = z.discriminatedUnion("type", [
  SendPromptMessageSchema,
  StopMessageSchema,
  ListModesMessageSchema,
  SetModeMessageSchema,
  ListModelsMessageSchema,
  SetModelMessageSchema,
  GetSessionsMessageSchema,
  LoadSessionMessageSchema,
  NewSessionMessageSchema,
  ResetToLiveSessionMessageSchema,
  InteractionResponseMessageSchema,
  ListCommandsMessageSchema,
  RunCommandMessageSchema,
  TerminalSendMessageSchema,
  PingMessageSchema,
]);

export type ClientToIdeMessage = z.infer<typeof ClientToIdeMessageSchema>;

// IDE -> Client messages
export const InitStateMessageSchema = createMessageSchema("INIT_STATE", {
  workspace: WorkspaceInfoSchema.optional(),
  activeAgentId: NonEmptyStringSchema.optional(),
  activeSessionId: NonEmptyStringSchema.optional(),
  activeModeId: NonEmptyStringSchema.optional(),
  activeModelId: NonEmptyStringSchema.optional(),
  busy: z.boolean(),
  agents: z.array(AgentInfoSchema),
  messages: z.array(ChatMessageSchema),
});

export const StateUpdateMessageSchema = createMessageSchema("STATE_UPDATE", {
  activeAgentId: NonEmptyStringSchema.optional(),
  activeSessionId: NonEmptyStringSchema.optional(),
  activeModeId: NonEmptyStringSchema.optional(),
  activeModelId: NonEmptyStringSchema.optional(),
  busy: z.boolean().optional(),
});

export const AgentsUpdateMessageSchema = createMessageSchema("AGENTS_UPDATE", {
  agents: z.array(AgentInfoSchema),
});

export const CapabilitiesMessageSchema = createMessageSchema("CAPABILITIES", {
  agentId: NonEmptyStringSchema,
  capabilities: AgentCapabilitiesSchema,
});

export const ChatMessageEventSchema = createMessageSchema("CHAT_MESSAGE", {
  message: ChatMessageSchema,
});

export const AgentProgressMessageSchema = createMessageSchema("AGENT_PROGRESS", {
  sessionId: NonEmptyStringSchema,
  status: z.enum(["idle", "thinking", "running_tool", "waiting_approval", "error"]),
  detail: z.string().optional(),
});

export const PromptResultMessageSchema = createMessageSchema("PROMPT_RESULT", {
  requestId: NonEmptyStringSchema.optional(),
  ok: z.boolean(),
  sessionId: NonEmptyStringSchema.optional(),
  error: z.string().optional(),
});

export const ModesPayloadMessageSchema = createMessageSchema("MODES_PAYLOAD", {
  modes: z.array(ModeOptionSchema),
  activeModeId: NonEmptyStringSchema.optional(),
});

export const ModelsPayloadMessageSchema = createMessageSchema("MODELS_PAYLOAD", {
  models: z.array(ModelOptionSchema),
  activeModelId: NonEmptyStringSchema.optional(),
});

export const SessionsPayloadMessageSchema = createMessageSchema("SESSIONS_PAYLOAD", {
  sessions: z.array(SessionSummarySchema),
  activeSessionId: NonEmptyStringSchema.optional(),
});

export const InteractionRequestMessageSchema = createMessageSchema("INTERACTION_REQUEST", {
  interactionId: NonEmptyStringSchema,
  sessionId: NonEmptyStringSchema,
  kind: z.enum(["approval", "question", "permission"]),
  title: NonEmptyStringSchema,
  detail: z.string().optional(),
  options: z.array(InteractionOptionSchema).optional(),
});

export const InteractionResolvedMessageSchema = createMessageSchema("INTERACTION_RESOLVED", {
  interactionId: NonEmptyStringSchema,
  resolution: z.enum(["approved", "rejected", "answered", "cancelled"]),
});

export const CommandsPayloadMessageSchema = createMessageSchema("COMMANDS_PAYLOAD", {
  commands: z.array(CommandSummarySchema),
});

export const CommandResultMessageSchema = createMessageSchema("COMMAND_RESULT", {
  commandId: NonEmptyStringSchema,
  ok: z.boolean(),
  output: z.string().optional(),
  error: z.string().optional(),
});

export const TerminalOutputMessageSchema = createMessageSchema("TERMINAL_OUTPUT", {
  terminalId: NonEmptyStringSchema,
  chunk: z.string(),
  exitCode: z.number().int().optional(),
});

export const WorkspaceInfoMessageSchema = createMessageSchema("WORKSPACE_INFO", {
  workspace: WorkspaceInfoSchema,
});

export const PongMessageSchema = createMessageSchema("PONG", {
  ts: z.number().int().nonnegative().optional(),
});

export const ErrorMessageSchema = createMessageSchema("ERROR", {
  code: NonEmptyStringSchema,
  message: NonEmptyStringSchema,
  recoverable: z.boolean().optional(),
});

export const IdeToClientMessageSchema = z.discriminatedUnion("type", [
  InitStateMessageSchema,
  StateUpdateMessageSchema,
  AgentsUpdateMessageSchema,
  CapabilitiesMessageSchema,
  ChatMessageEventSchema,
  AgentProgressMessageSchema,
  PromptResultMessageSchema,
  ModesPayloadMessageSchema,
  ModelsPayloadMessageSchema,
  SessionsPayloadMessageSchema,
  InteractionRequestMessageSchema,
  InteractionResolvedMessageSchema,
  CommandsPayloadMessageSchema,
  CommandResultMessageSchema,
  TerminalOutputMessageSchema,
  WorkspaceInfoMessageSchema,
  PongMessageSchema,
  ErrorMessageSchema,
]);

export type IdeToClientMessage = z.infer<typeof IdeToClientMessageSchema>;

export const ProtocolMessageSchema = z.discriminatedUnion("type", [
  ...ClientToIdeMessageSchema.options,
  ...IdeToClientMessageSchema.options,
]);

export type ProtocolMessage = z.infer<typeof ProtocolMessageSchema>;

export function parseClientMessage(input: unknown) {
  return ClientToIdeMessageSchema.safeParse(input);
}

export function parseIdeMessage(input: unknown) {
  return IdeToClientMessageSchema.safeParse(input);
}

export function parseProtocolMessage(input: unknown) {
  return ProtocolMessageSchema.safeParse(input);
}

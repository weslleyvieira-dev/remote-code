import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;

export const ProtocolVersionSchema = z.literal(PROTOCOL_VERSION);

export const NonEmptyStringSchema = z.string().min(1);

export const AgentCapabilitiesSchema = z.object({
  sendPrompt: z.boolean(),
  attachImages: z.boolean(),
  stopGeneration: z.boolean(),
  listSessions: z.boolean(),
  loadSession: z.boolean(),
  newSession: z.boolean(),
  listModes: z.boolean(),
  setMode: z.boolean(),
  listModels: z.boolean(),
  setModel: z.boolean(),
  userInteractions: z.boolean(),
  vscodeCommands: z.boolean(),
  terminal: z.boolean(),
});

export type AgentCapabilities = z.infer<typeof AgentCapabilitiesSchema>;

export const AgentInfoSchema = z.object({
  id: NonEmptyStringSchema,
  name: NonEmptyStringSchema,
  detected: z.boolean(),
  active: z.boolean(),
  capabilities: AgentCapabilitiesSchema,
});

export type AgentInfo = z.infer<typeof AgentInfoSchema>;

export const AttachmentImageSchema = z.object({
  id: NonEmptyStringSchema,
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  dataBase64: NonEmptyStringSchema,
  name: NonEmptyStringSchema.optional(),
});

export type AttachmentImage = z.infer<typeof AttachmentImageSchema>;

export const ChatMessageRoleSchema = z.enum(["user", "assistant", "system", "tool", "thinking"]);

export type ChatMessageRole = z.infer<typeof ChatMessageRoleSchema>;

export const ChatMessageSchema = z.object({
  id: NonEmptyStringSchema,
  sessionId: NonEmptyStringSchema,
  role: ChatMessageRoleSchema,
  content: z.string(),
  createdAt: NonEmptyStringSchema,
  toolName: NonEmptyStringSchema.optional(),
  status: z.enum(["streaming", "done", "error"]).optional(),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ModeOptionSchema = z.object({
  id: NonEmptyStringSchema,
  label: NonEmptyStringSchema,
  description: z.string().optional(),
});

export type ModeOption = z.infer<typeof ModeOptionSchema>;

export const ModelOptionSchema = z.object({
  id: NonEmptyStringSchema,
  label: NonEmptyStringSchema,
  provider: z.string().optional(),
});

export type ModelOption = z.infer<typeof ModelOptionSchema>;

export const SessionSummarySchema = z.object({
  id: NonEmptyStringSchema,
  title: z.string(),
  updatedAt: NonEmptyStringSchema,
  messageCount: z.number().int().nonnegative().optional(),
});

export type SessionSummary = z.infer<typeof SessionSummarySchema>;

export const InteractionOptionSchema = z.object({
  id: NonEmptyStringSchema,
  label: NonEmptyStringSchema,
  style: z.enum(["primary", "secondary", "danger"]).optional(),
});

export type InteractionOption = z.infer<typeof InteractionOptionSchema>;

export const WorkspaceInfoSchema = z.object({
  name: NonEmptyStringSchema,
  rootPath: z.string().optional(),
  branch: z.string().optional(),
});

export type WorkspaceInfo = z.infer<typeof WorkspaceInfoSchema>;

export const CommandSummarySchema = z.object({
  id: NonEmptyStringSchema,
  title: NonEmptyStringSchema,
  category: z.string().optional(),
  requiresConfirm: z.boolean().optional(),
});

export type CommandSummary = z.infer<typeof CommandSummarySchema>;

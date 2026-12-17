import type { ChatMessage, ChatMessageRole } from "@remote-code/protocol";
import { z } from "zod";

export const transcriptEntrySchema = z.object({
  step_index: z.number().int().nonnegative().optional(),
  source: z.string().optional(),
  type: z.string().optional(),
  status: z.string().optional(),
  created_at: z.string().optional(),
  content: z.unknown().optional(),
  tool_name: z.string().optional(),
});

export type TranscriptEntry = z.infer<typeof transcriptEntrySchema>;

function mapRole(entry: TranscriptEntry): ChatMessageRole {
  const source = entry.source?.toLowerCase() ?? "";
  const type = entry.type?.toUpperCase() ?? "";

  if (source === "user" || type.includes("USER")) {
    return "user";
  }
  if (type.includes("THOUGHT") || type.includes("THINKING")) {
    return "thinking";
  }
  if (source === "tool" || type.includes("TOOL")) {
    return "tool";
  }
  if (source === "system" || type.includes("SYSTEM")) {
    return "system";
  }
  return "assistant";
}

function mapStatus(rawStatus?: string): "streaming" | "done" | "error" {
  const upper = rawStatus?.toUpperCase() ?? "";
  if (
    upper === "RUNNING" ||
    upper === "PENDING" ||
    upper === "STREAMING" ||
    upper === "IN_PROGRESS"
  ) {
    return "streaming";
  }
  if (upper === "ERROR" || upper === "FAILED") {
    return "error";
  }
  return "done";
}

function extractContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    const items: unknown[] = content;
    return items
      .map((item): string => {
        if (typeof item === "string") {
          return item;
        }
        if (
          item !== null &&
          typeof item === "object" &&
          "text" in item &&
          typeof item.text === "string"
        ) {
          return item.text;
        }
        return "";
      })
      .filter((part) => part.length > 0)
      .join("\n");
  }
  if (content !== null && typeof content === "object") {
    if ("text" in content && typeof content.text === "string") {
      return content.text;
    }
    return JSON.stringify(content);
  }
  return "";
}

/**
 * Parses a single line from `transcript.jsonl` into a protocol `ChatMessage`.
 * Returns `null` for empty, partial, or corrupted lines so tailing never crashes.
 */
export function parseTranscriptLine(
  line: string,
  sessionId: string,
  fallbackIndex: number
): ChatMessage | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const parsed = transcriptEntrySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return null;
  }

  const entry = parsed.data;
  const index = entry.step_index ?? fallbackIndex;
  const content = extractContent(entry.content);

  return {
    id: `${sessionId}:${String(index)}`,
    sessionId,
    role: mapRole(entry),
    content,
    createdAt: entry.created_at ?? new Date(0).toISOString(),
    ...(entry.tool_name ? { toolName: entry.tool_name } : {}),
    status: mapStatus(entry.status),
  };
}

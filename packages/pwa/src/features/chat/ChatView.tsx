import type { AttachmentImage, ChatMessage } from "@remote-code/protocol";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type SyntheticEvent,
} from "react";
import {
  selectActiveCapabilities,
  useChatStore,
  type ProgressStatus,
} from "../../stores/chatStore.js";
import { fileToAttachmentImage, MAX_IMAGES_PER_PROMPT } from "./imageAttachment.js";
import { InteractionCards } from "./InteractionCards.js";
import { MarkdownContent } from "./MarkdownContent.js";
import { ModeModelBar } from "./ModeModelBar.js";

const PROGRESS_LABELS: Record<ProgressStatus, string> = {
  idle: "",
  thinking: "Pensando...",
  running_tool: "Executando ferramenta...",
  waiting_approval: "Aguardando aprovação...",
  error: "Erro durante a execução.",
};

function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <article
        aria-label="Sua mensagem"
        className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-sm"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-fg)",
        }}
      >
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
      </article>
    );
  }

  if (message.role === "thinking" || message.role === "tool" || message.role === "system") {
    const label =
      message.role === "thinking"
        ? "Pensamento"
        : message.role === "tool"
          ? `Ferramenta${message.toolName ? `: ${message.toolName}` : ""}`
          : "Sistema";

    return (
      <article
        aria-label={label}
        className="max-w-[92%] rounded-xl border px-3 py-2 text-xs"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--muted)",
        }}
      >
        <div className="mb-1 font-semibold uppercase tracking-wide">
          {label}
          {message.status === "streaming" ? " • ao vivo" : ""}
        </div>
        <MarkdownContent content={message.content} />
      </article>
    );
  }

  return (
    <article
      aria-label="Resposta do agente"
      className="max-w-[92%] rounded-2xl rounded-bl-sm border px-3.5 py-2.5"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: message.status === "error" ? "var(--danger)" : "var(--border)",
        color: "var(--fg)",
      }}
    >
      <MarkdownContent content={message.content} />
      {message.status === "streaming" ? (
        <div className="mt-1.5 text-xs font-medium" style={{ color: "var(--info)" }}>
          Escrevendo...
        </div>
      ) : null}
      {message.status === "error" ? (
        <div className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
          Resposta interrompida com erro.
        </div>
      ) : null}
    </article>
  );
}

export function ChatView() {
  const messages = useChatStore((s) => s.messages);
  const busy = useChatStore((s) => s.busy);
  const progressStatus = useChatStore((s) => s.progressStatus);
  const progressDetail = useChatStore((s) => s.progressDetail);
  const lastError = useChatStore((s) => s.lastError);
  const isSending = useChatStore((s) => s.isSending);
  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);
  const sendPrompt = useChatStore((s) => s.sendPrompt);
  const stopGeneration = useChatStore((s) => s.stopGeneration);
  const clearError = useChatStore((s) => s.clearError);

  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });

  const canAttachImages = capabilities?.attachImages === true;
  const canStop = capabilities?.stopGeneration !== false;

  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<AttachmentImage[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, progressStatus]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) {
      return;
    }

    setAttachmentError(null);
    const remainingSlots = MAX_IMAGES_PER_PROMPT - attachments.length;
    if (remainingSlots <= 0) {
      setAttachmentError(`Limite de ${String(MAX_IMAGES_PER_PROMPT)} imagens por mensagem.`);
      return;
    }

    const selected = files.slice(0, remainingSlots);
    const nextAttachments: AttachmentImage[] = [];
    for (const file of selected) {
      try {
        const converted = await fileToAttachmentImage(file);
        nextAttachments.push(converted);
      } catch (err) {
        setAttachmentError(err instanceof Error ? err.message : "Erro ao processar imagem.");
      }
    }

    if (nextAttachments.length > 0) {
      setAttachments((prev) => [...prev, ...nextAttachments]);
    }
  };

  const submitPrompt = async () => {
    if ((!text.trim() && attachments.length === 0) || isSending) {
      return;
    }
    const promptText = text;
    const promptImages = attachments.length > 0 ? attachments : undefined;
    setText("");
    setAttachments([]);
    setAttachmentError(null);
    await sendPrompt(promptText, promptImages);
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitPrompt();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitPrompt();
    }
  };

  const visibleError = lastError ?? attachmentError;
  const progressText =
    progressStatus !== "idle"
      ? progressDetail || PROGRESS_LABELS[progressStatus]
      : busy
        ? "Processando..."
        : null;

  return (
    <div className="flex h-full flex-col gap-3">
      <ModeModelBar />
      {visibleError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <span>{visibleError}</span>
          <button
            type="button"
            onClick={() => {
              clearError();
              setAttachmentError(null);
            }}
            aria-label="Fechar erro"
            className="min-h-11 min-w-11 shrink-0 px-2 font-semibold"
          >
            Fechar
          </button>
        </div>
      ) : null}

      <div
        role="log"
        aria-live="polite"
        aria-label="Mensagens do chat"
        className="flex-1 space-y-3 overflow-y-auto pr-1"
      >
        {messages.length === 0 ? (
          <div
            className="rounded-xl border p-4 text-center text-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--muted)",
            }}
          >
            Envie uma mensagem para iniciar a conversa com o agente.
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
        )}
        <div ref={bottomRef} />
      </div>

      <InteractionCards />

      {progressText ? (
        <div
          className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--info)",
          }}
        >
          <span className="truncate">{progressText}</span>
          {busy ? (
            <button
              type="button"
              disabled={!canStop}
              onClick={() => {
                void stopGeneration();
              }}
              title={canStop ? "Interromper geração" : "Interrupção indisponível neste agente"}
              className="min-h-11 shrink-0 rounded-lg border px-3 font-semibold disabled:opacity-50"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              Parar
            </button>
          ) : null}
        </div>
      ) : null}

      {attachments.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {attachments.map((img) => (
            <div
              key={img.id}
              className="relative flex items-center gap-2 rounded-xl border p-1.5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <img
                src={`data:${img.mimeType};base64,${img.dataBase64}`}
                alt={img.name ?? "Imagem anexada"}
                className="h-11 w-11 rounded-lg object-cover"
              />
              <button
                type="button"
                aria-label={`Remover ${img.name ?? "imagem"}`}
                onClick={() => {
                  setAttachments((prev) => prev.filter((item) => item.id !== img.id));
                }}
                className="min-h-11 min-w-11 px-2 text-xs font-semibold"
                style={{ color: "var(--danger)" }}
              >
                Remover
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-1.5">
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFileChange(e);
            }}
          />
          <button
            type="button"
            disabled={!canAttachImages}
            onClick={() => {
              fileInputRef.current?.click();
            }}
            aria-label="Anexar imagem"
            title={
              canAttachImages ? "Anexar imagem" : "Anexos de imagem indisponíveis neste agente"
            }
            className="min-h-11 min-w-11 shrink-0 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--fg)",
            }}
          >
            Img
          </button>

          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Digite seu prompt..."
            aria-label="Mensagem para o agente"
            className="min-h-11 flex-1 resize-none rounded-xl border px-3 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--fg)",
            }}
          />

          <button
            type="submit"
            disabled={(!text.trim() && attachments.length === 0) || isSending}
            className="min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {isSending ? "Enviando..." : "Enviar"}
          </button>
        </div>

        {!canAttachImages && capabilities ? (
          <p className="text-[11px]" style={{ color: "var(--muted)" }}>
            Anexos de imagem indisponíveis neste agente.
          </p>
        ) : null}
      </form>
    </div>
  );
}

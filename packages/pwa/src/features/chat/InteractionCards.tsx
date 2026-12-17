import { useState, type SyntheticEvent } from "react";
import {
  selectActiveCapabilities,
  useChatStore,
  type PendingInteraction,
} from "../../stores/chatStore.js";

const KIND_LABELS: Record<PendingInteraction["kind"], string> = {
  approval: "Aprovação",
  permission: "Permissão",
  question: "Pergunta",
};

function InteractionCard({
  interaction,
  canRespond,
}: {
  interaction: PendingInteraction;
  canRespond: boolean;
}) {
  const respondInteraction = useChatStore((s) => s.respondInteraction);
  const [answerText, setAnswerText] = useState("");

  const handleTextSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = answerText.trim();
    if (!trimmed || !canRespond) {
      return;
    }
    void respondInteraction(interaction.interactionId, "text", {
      text: trimmed,
    });
  };

  return (
    <article
      role="region"
      aria-label={`${KIND_LABELS[interaction.kind]}: ${interaction.title}`}
      className="space-y-2.5 rounded-xl border p-3.5"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--warning)",
        color: "var(--fg)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--warning)" }}
        >
          {KIND_LABELS[interaction.kind]}
        </span>
      </div>

      <h3 className="text-sm font-semibold">{interaction.title}</h3>

      {interaction.detail ? (
        <p className="whitespace-pre-wrap break-words text-xs" style={{ color: "var(--muted)" }}>
          {interaction.detail}
        </p>
      ) : null}

      {!canRespond ? (
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          Interações indisponíveis neste agente.
        </p>
      ) : interaction.options && interaction.options.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {interaction.options.map((opt) => {
            const isDanger = opt.style === "danger";
            const isPrimary = opt.style === "primary";
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  void respondInteraction(interaction.interactionId, "option", {
                    optionId: opt.id,
                  });
                }}
                className="min-h-11 rounded-xl border px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: isPrimary ? "var(--accent)" : "var(--bg)",
                  borderColor: isDanger
                    ? "var(--danger)"
                    : isPrimary
                      ? "var(--accent)"
                      : "var(--border)",
                  color: isPrimary ? "var(--accent-fg)" : isDanger ? "var(--danger)" : "var(--fg)",
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : interaction.kind === "question" ? (
        <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={answerText}
            onChange={(e) => {
              setAnswerText(e.target.value);
            }}
            placeholder="Sua resposta..."
            aria-label="Resposta para o agente"
            className="min-h-11 flex-1 rounded-xl border px-3 text-sm"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
              color: "var(--fg)",
            }}
          />
          <button
            type="submit"
            disabled={!answerText.trim()}
            className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Responder
          </button>
        </form>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              void respondInteraction(interaction.interactionId, "approve");
            }}
            className="min-h-11 flex-1 rounded-xl px-4 text-xs font-semibold"
            style={{
              backgroundColor: "var(--success)",
              color: "var(--accent-fg)",
            }}
          >
            Aprovar
          </button>
          <button
            type="button"
            onClick={() => {
              void respondInteraction(interaction.interactionId, "reject");
            }}
            className="min-h-11 flex-1 rounded-xl border px-4 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            Rejeitar
          </button>
        </div>
      )}
    </article>
  );
}

export function InteractionCards() {
  const pendingInteractions = useChatStore((s) => s.pendingInteractions);
  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);

  if (pendingInteractions.length === 0) {
    return null;
  }

  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });
  const canRespond = capabilities?.userInteractions !== false;

  return (
    <div className="space-y-2">
      {pendingInteractions.map((interaction) => (
        <InteractionCard
          key={interaction.interactionId}
          interaction={interaction}
          canRespond={canRespond}
        />
      ))}
    </div>
  );
}

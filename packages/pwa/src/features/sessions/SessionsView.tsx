import { useEffect } from "react";
import { selectActiveCapabilities, useChatStore } from "../../stores/chatStore.js";

export interface SessionsViewProps {
  onOpenChat: () => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SessionsView({ onOpenChat }: SessionsViewProps) {
  const sessions = useChatStore((s) => s.sessions);
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const isLoadingSessions = useChatStore((s) => s.isLoadingSessions);
  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);
  const fetchSessions = useChatStore((s) => s.fetchSessions);
  const loadSession = useChatStore((s) => s.loadSession);
  const newSession = useChatStore((s) => s.newSession);
  const resetToLiveSession = useChatStore((s) => s.resetToLiveSession);

  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });

  const canListSessions = capabilities?.listSessions !== false;
  const canLoadSession = capabilities?.loadSession !== false;
  const canNewSession = capabilities?.newSession !== false;

  useEffect(() => {
    if (canListSessions) {
      void fetchSessions();
    }
  }, [canListSessions, fetchSessions]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Sessões</h2>
        <button
          type="button"
          disabled={!canListSessions || isLoadingSessions}
          onClick={() => {
            void fetchSessions();
          }}
          className="min-h-11 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        >
          {isLoadingSessions ? "Atualizando..." : "Atualizar"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!canNewSession}
          onClick={() => {
            void newSession().then((ok) => {
              if (ok) {
                onOpenChat();
              }
            });
          }}
          title={
            canNewSession ? "Iniciar nova conversa" : "Nova conversa indisponível neste agente"
          }
          className="min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          Nova conversa
        </button>

        <button
          type="button"
          disabled={!canLoadSession}
          onClick={() => {
            void resetToLiveSession().then((ok) => {
              if (ok) {
                onOpenChat();
              }
            });
          }}
          className="min-h-11 rounded-xl border px-4 text-sm font-semibold disabled:opacity-50"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        >
          Voltar para conversa ativa
        </button>
      </div>

      {!canListSessions ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Listagem de sessões indisponível neste agente.
        </p>
      ) : isLoadingSessions && sessions.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Carregando sessões...
        </p>
      ) : sessions.length === 0 ? (
        <div
          className="rounded-xl border p-4 text-sm"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--muted)",
          }}
        >
          Nenhuma sessão encontrada.
        </div>
      ) : (
        <div className="space-y-2">
          {sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <button
                key={session.id}
                type="button"
                disabled={!canLoadSession}
                onClick={() => {
                  void loadSession(session.id).then((ok) => {
                    if (ok) {
                      onOpenChat();
                    }
                  });
                }}
                className="flex min-h-11 w-full flex-col items-start rounded-xl border p-3.5 text-left disabled:opacity-60"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: isActive ? "var(--accent)" : "var(--border)",
                  color: "var(--fg)",
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {session.title || session.id}
                  </span>
                  {isActive ? (
                    <span
                      className="shrink-0 text-xs font-semibold"
                      style={{ color: "var(--accent)" }}
                    >
                      Ativa
                    </span>
                  ) : null}
                </div>
                <div
                  className="mt-1 flex items-center gap-3 text-xs"
                  style={{ color: "var(--muted)" }}
                >
                  <span>{formatDateTime(session.updatedAt)}</span>
                  {session.messageCount !== undefined ? (
                    <span>{session.messageCount} msgs</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

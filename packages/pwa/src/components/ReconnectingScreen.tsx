import type { PwaConnectionStatus } from "../stores/connectionStore.js";

interface ReconnectingScreenProps {
  status: Exclude<PwaConnectionStatus, "unpaired" | "connected">;
  reconnectAttempt: number;
  queuedCount: number;
  error: string | null;
  onRetry: () => void;
  onUnpair: () => void;
}

const STATUS_COPY: Record<
  Exclude<PwaConnectionStatus, "unpaired" | "connected">,
  { title: string; subtitle: string }
> = {
  connecting: {
    title: "Conectando ao VS Code...",
    subtitle: "Estabelecendo túnel WebSocket cifrado ponta a ponta.",
  },
  reconnecting: {
    title: "Reconectando...",
    subtitle: "Conexão perdida com o relay. Tentando reconectar automaticamente.",
  },
  offline: {
    title: "Sem conexão com a internet",
    subtitle: "Modo offline ativo. A conexão será retomada assim que a rede voltar.",
  },
  error: {
    title: "Falha na conexão",
    subtitle: "Não foi possível conectar ao relay configurado.",
  },
};

export function ReconnectingScreen({
  status,
  reconnectAttempt,
  queuedCount,
  error,
  onRetry,
  onUnpair,
}: ReconnectingScreenProps) {
  const copy = STATUS_COPY[status];

  return (
    <main
      className="flex min-h-full flex-col justify-center px-5 py-8"
      style={{
        paddingTop: "max(2rem, env(safe-area-inset-top))",
        paddingBottom: "max(2rem, env(safe-area-inset-bottom))",
      }}
    >
      <section
        aria-live="polite"
        className="mx-auto w-full max-w-md rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full"
            style={{
              backgroundColor: status === "error" ? "var(--danger)" : "var(--warning)",
            }}
          />
          <h1 className="text-lg font-semibold">{copy.title}</h1>
        </div>

        <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
          {copy.subtitle}
        </p>

        {reconnectAttempt > 0 ? (
          <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
            Tentativa de reconexão: {reconnectAttempt}
          </p>
        ) : null}

        {queuedCount > 0 ? (
          <p
            className="mt-3 rounded-lg border px-3 py-2 text-xs"
            style={{
              borderColor: "var(--info)",
              color: "var(--info)",
            }}
          >
            {queuedCount} mensagem(ns) na fila — serão enviadas ao reconectar.
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border px-3 py-2 text-sm"
            style={{
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-semibold"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Tentar agora
          </button>
          <button
            type="button"
            onClick={onUnpair}
            className="min-h-11 w-full rounded-xl border px-4 py-2.5 text-sm font-medium"
            style={{
              borderColor: "var(--border)",
              color: "var(--fg)",
              backgroundColor: "transparent",
            }}
          >
            Desparear dispositivo
          </button>
        </div>
      </section>
    </main>
  );
}

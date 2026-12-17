import { useState, type SyntheticEvent } from "react";
import { selectActiveCapabilities, useChatStore } from "../../stores/chatStore.js";
import { useCommandsStore } from "../../stores/commandsStore.js";

export function TerminalPanel() {
  const terminalChunks = useCommandsStore((s) => s.terminalChunks);
  const terminalExitCode = useCommandsStore((s) => s.terminalExitCode);
  const isRunningTerminal = useCommandsStore((s) => s.isRunningTerminal);
  const sendTerminalCommand = useCommandsStore((s) => s.sendTerminalCommand);
  const clearTerminal = useCommandsStore((s) => s.clearTerminal);

  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);
  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });

  const canUseTerminal = capabilities?.terminal !== false;
  const [commandInput, setCommandInput] = useState("");

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = commandInput.trim();
    if (!trimmed || !canUseTerminal) {
      return;
    }
    setCommandInput("");
    void sendTerminalCommand(trimmed);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Terminal remoto</h3>
          {terminalExitCode !== undefined ? (
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--surface)",
                color: terminalExitCode === 0 ? "var(--success)" : "var(--danger)",
              }}
            >
              Código: {terminalExitCode}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={clearTerminal}
          className="min-h-11 rounded-xl border px-3 text-xs font-semibold"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        >
          Limpar
        </button>
      </div>

      {!canUseTerminal ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Terminal remoto indisponível neste agente.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={commandInput}
          disabled={!canUseTerminal}
          onChange={(e) => {
            setCommandInput(e.target.value);
          }}
          placeholder="Ex: git status ou pnpm test"
          aria-label="Comando de terminal"
          className="min-h-11 flex-1 rounded-xl border px-3 text-sm disabled:opacity-50"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        />
        <button
          type="submit"
          disabled={!canUseTerminal || !commandInput.trim() || isRunningTerminal}
          className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          {isRunningTerminal ? "Rodando..." : "Executar"}
        </button>
      </form>

      <pre
        aria-label="Saída do terminal"
        className="max-h-80 min-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl border p-3 font-mono text-xs leading-relaxed"
        style={{
          backgroundColor: "var(--bg)",
          borderColor: "var(--border)",
          color: "var(--fg)",
        }}
      >
        {terminalChunks.length > 0
          ? terminalChunks.join("")
          : "Nenhuma saída registrada. Envie um comando permitido pela allowlist."}
      </pre>
    </div>
  );
}

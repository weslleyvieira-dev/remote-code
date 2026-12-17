import type { CommandSummary } from "@remote-code/protocol";
import { useEffect, useState, type SyntheticEvent } from "react";
import { BottomSheet } from "../../components/BottomSheet.js";
import { selectActiveCapabilities, useChatStore } from "../../stores/chatStore.js";
import { useCommandsStore } from "../../stores/commandsStore.js";
import {
  DEFAULT_QUICK_SHORTCUTS,
  loadQuickShortcutIds,
  resolveQuickShortcuts,
  saveQuickShortcutIds,
  toggleShortcutId,
} from "./quickShortcuts.js";
import { TerminalPanel } from "./TerminalPanel.js";

export function CommandsView() {
  const commands = useCommandsStore((s) => s.commands);
  const isLoading = useCommandsStore((s) => s.isLoading);
  const runningCommandId = useCommandsStore((s) => s.runningCommandId);
  const lastResult = useCommandsStore((s) => s.lastResult);
  const fetchCommands = useCommandsStore((s) => s.fetchCommands);
  const runCommand = useCommandsStore((s) => s.runCommand);
  const clearResult = useCommandsStore((s) => s.clearResult);

  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);
  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });

  const canRunCommands = capabilities?.vscodeCommands !== false;

  const [query, setQuery] = useState("");
  const [subTab, setSubTab] = useState<"palette" | "terminal">("palette");
  const [confirmTarget, setConfirmTarget] = useState<CommandSummary | null>(null);
  const [shortcutIds, setShortcutIds] = useState<string[]>(() => loadQuickShortcutIds());
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const quickShortcuts = resolveQuickShortcuts(shortcutIds, commands);
  const configurableCommands = commands.length > 0 ? commands : DEFAULT_QUICK_SHORTCUTS;

  const updateShortcuts = (nextIds: string[]) => {
    setShortcutIds(nextIds);
    saveQuickShortcutIds(nextIds);
  };

  useEffect(() => {
    if (canRunCommands) {
      void fetchCommands();
    }
  }, [canRunCommands, fetchCommands]);

  const handleSearch = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void fetchCommands(query);
  };

  const handleTrigger = (cmd: CommandSummary) => {
    if (!canRunCommands) {
      return;
    }
    if (cmd.requiresConfirm) {
      setConfirmTarget(cmd);
      return;
    }
    void runCommand(cmd.id, false);
  };

  const normalizedQuery = query.trim().toLowerCase();
  const filteredCommands = normalizedQuery
    ? commands.filter((cmd) => {
        const haystack = `${cmd.id} ${cmd.title} ${cmd.category ?? ""}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : commands;

  return (
    <section className="space-y-4">
      <div
        role="tablist"
        aria-label="Seções de comandos"
        className="grid grid-cols-2 gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "palette"}
          onClick={() => {
            setSubTab("palette");
          }}
          className="min-h-11 rounded-lg text-xs font-semibold"
          style={{
            backgroundColor: subTab === "palette" ? "var(--accent)" : "transparent",
            color: subTab === "palette" ? "var(--accent-fg)" : "var(--muted)",
          }}
        >
          Paleta e atalhos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "terminal"}
          onClick={() => {
            setSubTab("terminal");
          }}
          className="min-h-11 rounded-lg text-xs font-semibold"
          style={{
            backgroundColor: subTab === "terminal" ? "var(--accent)" : "transparent",
            color: subTab === "terminal" ? "var(--accent-fg)" : "var(--muted)",
          }}
        >
          Terminal
        </button>
      </div>

      {subTab === "terminal" ? (
        <TerminalPanel />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Paleta de comandos</h2>
            <button
              type="button"
              disabled={!canRunCommands || isLoading}
              onClick={() => {
                void fetchCommands(query);
              }}
              className="min-h-11 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--fg)",
              }}
            >
              {isLoading ? "Buscando..." : "Atualizar"}
            </button>
          </div>

          {lastResult ? (
            <div
              role="status"
              className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: lastResult.ok ? "var(--success)" : "var(--danger)",
                color: lastResult.ok ? "var(--success)" : "var(--danger)",
              }}
            >
              <span>
                {lastResult.ok
                  ? (lastResult.output ?? `Executado: ${lastResult.commandId}`)
                  : (lastResult.error ?? `Falha em ${lastResult.commandId}`)}
              </span>
              <button
                type="button"
                onClick={clearResult}
                className="min-h-11 min-w-11 shrink-0 px-2 font-semibold"
              >
                Fechar
              </button>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--muted)" }}
              >
                Atalhos rápidos
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsConfigOpen(true);
                }}
                className="min-h-11 rounded-xl px-2.5 text-xs font-semibold"
                style={{ color: "var(--accent)" }}
              >
                Configurar
              </button>
            </div>

            {quickShortcuts.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Nenhum atalho configurado. Toque em Configurar para adicionar.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {quickShortcuts.map((shortcut) => (
                  <button
                    key={shortcut.id}
                    type="button"
                    disabled={!canRunCommands || runningCommandId === shortcut.id}
                    onClick={() => {
                      handleTrigger(shortcut);
                    }}
                    className="min-h-11 truncate rounded-xl border px-3 text-left text-xs font-semibold disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--fg)",
                    }}
                  >
                    {shortcut.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--muted)" }}
              >
                Atalhos rápidos
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsConfigOpen(true);
                }}
                className="min-h-11 rounded-xl px-2.5 text-xs font-semibold"
                style={{ color: "var(--accent)" }}
              >
                Configurar
              </button>
            </div>

            {quickShortcuts.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Nenhum atalho configurado. Toque em Configurar para adicionar.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {quickShortcuts.map((shortcut) => (
                  <button
                    key={shortcut.id}
                    type="button"
                    disabled={!canRunCommands || runningCommandId === shortcut.id}
                    onClick={() => {
                      handleTrigger(shortcut);
                    }}
                    className="min-h-11 truncate rounded-xl border px-3 text-left text-xs font-semibold disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--fg)",
                    }}
                  >
                    {shortcut.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              placeholder="Buscar comando na allowlist..."
              aria-label="Buscar comando"
              className="min-h-11 flex-1 rounded-xl border px-3 text-sm"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--fg)",
              }}
            />
            <button
              type="submit"
              disabled={!canRunCommands || isLoading}
              className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Buscar
            </button>
          </form>

          {!canRunCommands ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Execução de comandos indisponível neste agente.
            </p>
          ) : isLoading && filteredCommands.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Carregando comandos permitidos...
            </p>
          ) : filteredCommands.length === 0 ? (
            <div
              className="rounded-xl border p-4 text-sm"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--muted)",
              }}
            >
              Nenhum comando encontrado na allowlist.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredCommands.map((cmd) => {
                const isRunning = runningCommandId === cmd.id;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => {
                      handleTrigger(cmd);
                    }}
                    className="flex min-h-11 w-full flex-col items-start rounded-xl border p-3.5 text-left disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--fg)",
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{cmd.title}</span>
                      {cmd.requiresConfirm ? (
                        <span
                          className="shrink-0 text-[11px] font-semibold"
                          style={{ color: "var(--warning)" }}
                        >
                          Confirmação
                        </span>
                      ) : null}
                    </div>
                    <div
                      className="mt-1 flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: "var(--muted)" }}
                    >
                      {cmd.category ? <span>{cmd.category}</span> : null}
                      <span>{cmd.id}</span>
                      {isRunning ? <span>• Executando...</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <BottomSheet
            open={confirmTarget !== null}
            title="Confirmar ação sensível"
            onClose={() => {
              setConfirmTarget(null);
            }}
          >
            {confirmTarget ? (
              <div className="space-y-4">
                <p className="text-sm">
                  Deseja executar <span className="font-semibold">{confirmTarget.title}</span> (
                  <code className="text-xs">{confirmTarget.id}</code>)?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmTarget(null);
                    }}
                    className="min-h-11 flex-1 rounded-xl border px-4 text-sm font-semibold"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--fg)",
                    }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = confirmTarget;
                      setConfirmTarget(null);
                      void runCommand(target.id, true);
                    }}
                    className="min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold"
                    style={{
                      backgroundColor: "var(--danger)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            ) : null}
          </BottomSheet>

          <BottomSheet
            open={isConfigOpen}
            title="Configurar atalhos rápidos"
            onClose={() => {
              setIsConfigOpen(false);
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Escolha os comandos exibidos nos atalhos rápidos.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    updateShortcuts(DEFAULT_QUICK_SHORTCUTS.map((s) => s.id));
                  }}
                  className="min-h-11 shrink-0 px-2 text-xs font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  Restaurar padrão
                </button>
              </div>
              <div className="space-y-2">
                {configurableCommands.map((cmd) => {
                  const checked = shortcutIds.includes(cmd.id);
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      onClick={() => {
                        updateShortcuts(toggleShortcutId(shortcutIds, cmd.id));
                      }}
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left"
                      style={{
                        backgroundColor: "var(--bg)",
                        borderColor: checked ? "var(--accent)" : "var(--border)",
                        color: "var(--fg)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{cmd.title}</div>
                        <div className="truncate text-xs" style={{ color: "var(--muted)" }}>
                          {cmd.id}
                        </div>
                      </div>
                      <span
                        className="shrink-0 text-xs font-semibold"
                        style={{ color: checked ? "var(--accent)" : "var(--muted)" }}
                      >
                        {checked ? "Ativo" : "Inativo"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </BottomSheet>
        </>
      )}
    </section>
  );
}

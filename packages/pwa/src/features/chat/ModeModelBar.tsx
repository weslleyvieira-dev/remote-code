import { useState } from "react";
import { BottomSheet } from "../../components/BottomSheet.js";
import { selectActiveCapabilities, useChatStore } from "../../stores/chatStore.js";

type SheetKind = "mode" | "model" | null;

interface SheetOptionItem {
  id: string;
  label: string;
  subtitle?: string | undefined;
}

interface OptionSheetProps {
  open: boolean;
  title: string;
  canSelect: boolean;
  readOnlyHint: string;
  loading: boolean;
  loadingText: string;
  emptyText: string;
  options: SheetOptionItem[];
  activeId: string | undefined;
  onSelect: (id: string) => Promise<boolean>;
  onClose: () => void;
}

function OptionSheet({
  open,
  title,
  canSelect,
  readOnlyHint,
  loading,
  loadingText,
  emptyText,
  options,
  activeId,
  onSelect,
  onClose,
}: OptionSheetProps) {
  return (
    <BottomSheet open={open} title={title} onClose={onClose}>
      {!canSelect ? (
        <p
          className="mb-3 rounded-xl border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg)",
            borderColor: "var(--border)",
            color: "var(--muted)",
          }}
        >
          {readOnlyHint}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {loadingText}
        </p>
      ) : options.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {emptyText}
        </p>
      ) : (
        <div className="space-y-2">
          {options.map((item) => {
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!canSelect}
                onClick={() => {
                  void onSelect(item.id).then((ok) => {
                    if (ok) {
                      onClose();
                    }
                  });
                }}
                className="flex min-h-11 w-full flex-col items-start rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: isActive ? "var(--accent)" : "var(--border)",
                  color: "var(--fg)",
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{item.label}</span>
                  {isActive ? (
                    <span className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                      Ativo
                    </span>
                  ) : null}
                </div>
                {item.subtitle ? (
                  <span className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                    {item.subtitle}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
}

export function ModeModelBar() {
  const [openSheet, setOpenSheet] = useState<SheetKind>(null);

  const activeAgentId = useChatStore((s) => s.activeAgentId);
  const agents = useChatStore((s) => s.agents);
  const capabilitiesByAgent = useChatStore((s) => s.capabilitiesByAgent);
  const activeModeId = useChatStore((s) => s.activeModeId);
  const activeModelId = useChatStore((s) => s.activeModelId);
  const modes = useChatStore((s) => s.modes);
  const models = useChatStore((s) => s.models);
  const isLoadingModes = useChatStore((s) => s.isLoadingModes);
  const isLoadingModels = useChatStore((s) => s.isLoadingModels);
  const fetchModes = useChatStore((s) => s.fetchModes);
  const selectMode = useChatStore((s) => s.selectMode);
  const fetchModels = useChatStore((s) => s.fetchModels);
  const selectModel = useChatStore((s) => s.selectModel);

  const capabilities = selectActiveCapabilities({
    activeAgentId,
    agents,
    capabilitiesByAgent,
  });

  const canListModes = capabilities?.listModes === true;
  const canSetMode = capabilities?.setMode === true;
  const canListModels = capabilities?.listModels === true;
  const canSetModel = capabilities?.setModel === true;

  const activeModeLabel = modes.find((m) => m.id === activeModeId)?.label ?? activeModeId ?? "Modo";
  const activeModelLabel =
    models.find((m) => m.id === activeModelId)?.label ?? activeModelId ?? "Modelo";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canListModes}
          onClick={() => {
            setOpenSheet("mode");
            void fetchModes();
          }}
          aria-label="Selecionar modo"
          title={canListModes ? "Selecionar modo" : "Modos indisponíveis neste agente"}
          className="min-h-11 max-w-[48%] truncate rounded-xl border px-3 text-xs font-medium disabled:opacity-50"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        >
          Modo: {activeModeLabel}
        </button>

        <button
          type="button"
          disabled={!canListModels}
          onClick={() => {
            setOpenSheet("model");
            void fetchModels();
          }}
          aria-label="Selecionar modelo"
          title={canListModels ? "Ver ou selecionar modelo" : "Modelos indisponíveis neste agente"}
          className="min-h-11 max-w-[48%] truncate rounded-xl border px-3 text-xs font-medium disabled:opacity-50"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--fg)",
          }}
        >
          Modelo: {activeModelLabel}
        </button>
      </div>

      <OptionSheet
        open={openSheet === "mode"}
        title="Modo do agente"
        canSelect={canSetMode}
        readOnlyHint="Troca de modo indisponível neste agente (somente leitura)."
        loading={isLoadingModes}
        loadingText="Carregando modos..."
        emptyText="Nenhum modo disponível."
        options={modes.map((m) => ({
          id: m.id,
          label: m.label,
          subtitle: m.description,
        }))}
        activeId={activeModeId}
        onSelect={selectMode}
        onClose={() => {
          setOpenSheet(null);
        }}
      />

      <OptionSheet
        open={openSheet === "model"}
        title="Modelo do agente"
        canSelect={canSetModel}
        readOnlyHint="Troca de modelo indisponível neste agente (somente leitura)."
        loading={isLoadingModels}
        loadingText="Carregando modelos..."
        emptyText="Nenhum modelo disponível."
        options={models.map((m) => ({
          id: m.id,
          label: m.label,
          subtitle: m.provider,
        }))}
        activeId={activeModelId}
        onSelect={selectModel}
        onClose={() => {
          setOpenSheet(null);
        }}
      />
    </>
  );
}

import { useEffect, useState } from "react";
import { PairingScreen } from "../components/PairingScreen.js";
import { ReconnectingScreen } from "../components/ReconnectingScreen.js";
import { ChatView } from "../features/chat/ChatView.js";
import { SessionsView } from "../features/sessions/SessionsView.js";
import { useChatStore } from "../stores/chatStore.js";
import { useConnectionStore } from "../stores/connectionStore.js";
import { BRAND } from "../theme/brand.js";
import {
  applyThemeToTarget,
  isThemeMode,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from "../theme/theme.js";

type ActiveTab = "chat" | "sessions" | "commands" | "settings";

function getInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return isThemeMode(stored) ? stored : "system";
}

export function App() {
  const {
    status,
    error,
    reconnectAttempt,
    queuedMessages,
    initFromLocation,
    pairWithUrl,
    connect,
    unpair,
    setOffline,
  } = useConnectionStore();

  const [themeMode, setThemeMode] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const target = {
      setThemeAttribute: (resolved: "light" | "dark") => {
        document.documentElement.setAttribute("data-theme", resolved);
      },
      setThemeColorMeta: (color: string) => {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
          meta.setAttribute("content", color);
        }
      },
    };

    applyThemeToTarget(themeMode, media.matches, target);
    localStorage.setItem(THEME_STORAGE_KEY, themeMode);

    const onChange = (event: MediaQueryListEvent) => {
      applyThemeToTarget(themeMode, event.matches, target);
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, [themeMode]);

  useEffect(() => {
    useConnectionStore.getState().configure({
      onIdeMessage: (message) => {
        useChatStore.getState().handleIdeMessage(message);
      },
    });

    void initFromLocation(window.location.href).then((pairedFromUrl) => {
      if (pairedFromUrl && window.location.hash.includes("k=")) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`
        );
      }
    });

    const onOnline = () => {
      setOffline(false);
    };
    const onOffline = () => {
      setOffline(true);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [initFromLocation, setOffline]);

  if (status === "unpaired") {
    return <PairingScreen error={error} onPairUrl={pairWithUrl} />;
  }

  if (status !== "connected") {
    return (
      <ReconnectingScreen
        status={status}
        reconnectAttempt={reconnectAttempt}
        queuedCount={queuedMessages.length}
        error={error}
        onRetry={connect}
        onUnpair={unpair}
      />
    );
  }

  return (
    <div
      className="flex h-full flex-col"
      style={{
        paddingTop: "env(safe-area-inset-top)",
      }}
    >
      <header
        className="flex items-center justify-between border-b px-4 py-3"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: "var(--success)" }}
          />
          <span className="text-sm font-semibold">{BRAND.shortName}</span>
        </div>
        <span className="text-xs" style={{ color: "var(--success)" }}>
          Conectado (E2E)
        </span>
      </header>

      <main className={activeTab === "chat" ? "min-h-0 flex-1 p-4" : "flex-1 overflow-y-auto p-4"}>
        {activeTab === "chat" ? (
          <ChatView />
        ) : activeTab === "sessions" ? (
          <SessionsView
            onOpenChat={() => {
              setActiveTab("chat");
            }}
          />
        ) : activeTab === "settings" ? (
          <section className="space-y-4">
            <h2 className="text-base font-semibold">Configurações</h2>
            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <label htmlFor="theme-select" className="block text-sm font-medium">
                Tema
              </label>
              <select
                id="theme-select"
                value={themeMode}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isThemeMode(val)) {
                    setThemeMode(val);
                  }
                }}
                className="mt-2 min-h-11 w-full rounded-xl border px-3 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                  color: "var(--fg)",
                }}
              >
                <option value="system">Sistema</option>
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
              </select>
            </div>
            <button
              type="button"
              onClick={unpair}
              className="min-h-11 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              Desparear dispositivo
            </button>
          </section>
        ) : (
          <section
            className="rounded-xl border p-4 text-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--muted)",
            }}
          >
            Dispositivo pareado e conectado com criptografia ponta a ponta.
          </section>
        )}
      </main>

      <nav
        aria-label="Navegação principal"
        className="grid grid-cols-4 border-t"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {(
          [
            ["chat", "Chat"],
            ["sessions", "Sessões"],
            ["commands", "Comandos"],
            ["settings", "Config"],
          ] as const
        ).map(([id, label]) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                setActiveTab(id);
              }}
              className="min-h-11 px-2 py-2 text-xs font-medium"
              style={{
                color: isActive ? "var(--accent)" : "var(--muted)",
              }}
            >
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

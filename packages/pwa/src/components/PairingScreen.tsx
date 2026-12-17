import { useState, type SyntheticEvent } from "react";
import { BRAND } from "../theme/brand.js";
import type { ThemeMode } from "../theme/theme.js";
import { ThemeSelector } from "./ThemeSelector.js";

interface PairingScreenProps {
  error: string | null;
  onPairUrl: (url: string) => Promise<void>;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
}

export function PairingScreen({ error, onPairUrl, themeMode, onChangeTheme }: PairingScreenProps) {
  const [urlInput, setUrlInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setLocalError("Cole o link de pareamento gerado no VS Code.");
      return;
    }

    setLocalError(null);
    setSubmitting(true);
    try {
      await onPairUrl(trimmed);
    } catch {
      setLocalError("Link inválido. Verifique se o link contém ?token=... e o fragmento #k=...");
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError ?? error;

  return (
    <main
      className="flex min-h-full flex-col justify-center px-5 py-8"
      style={{
        paddingTop: "max(2rem, env(safe-area-inset-top))",
        paddingBottom: "max(2rem, env(safe-area-inset-bottom))",
      }}
    >
      <section
        aria-labelledby="pairing-title"
        className="mx-auto w-full max-w-md rounded-2xl border p-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <p
          className="text-xs font-medium uppercase tracking-wider"
          style={{ color: "var(--accent)" }}
        >
          Pareamento E2E
        </p>
        <h1 id="pairing-title" className="mt-1 text-2xl font-bold">
          {BRAND.name}
        </h1>
        <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
          Escaneie o QR Code na sidebar do VS Code ou cole abaixo o link de pareamento. A chave{" "}
          <code>#k=</code> fica salva apenas neste dispositivo.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <label htmlFor="pairing-url-input" className="block text-sm font-medium">
              Link de pareamento
            </label>
            <input
              id="pairing-url-input"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://relay.exemplo/?token=...#k=..."
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
              }}
              className="mt-1.5 min-h-11 w-full rounded-xl border px-3 py-2 text-sm focus:outline-2"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)",
                color: "var(--fg)",
                outlineColor: "var(--accent)",
              }}
            />
          </div>

          {displayError ? (
            <p
              role="alert"
              className="rounded-lg border px-3 py-2 text-sm"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              {displayError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {submitting ? "Pareando..." : "Conectar ao VS Code"}
          </button>
        </form>
        <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <ThemeSelector id="pairing-theme-select" value={themeMode} onChange={onChangeTheme} />
        </div>
      </section>
    </main>
  );
}

import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import type * as vscode from "vscode";
import { z } from "zod";
import { EXTENSION_BRAND } from "../brand.js";
import type { RelayConnectionState } from "../transport/relayClient.js";

const webviewActionSchema = z.object({
  type: z.enum(["connect", "disconnect", "regenerate", "copy"]),
});

export interface PairingSidebarHandlers {
  onConnect: () => Promise<void>;
  onDisconnect: () => void;
  onRegenerate: () => Promise<void>;
  onCopyUrl: () => Promise<void>;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const STATE_DISPLAY: Record<RelayConnectionState, string> = {
  disconnected: "Desconectado",
  connecting: "Conectando...",
  connected: "Conectado",
  reconnecting: "Reconectando...",
};

/**
 * Sidebar WebviewView showing the E2E pairing QR code, connection state,
 * and quick actions for connecting, copying the link, or rotating keys.
 */
export class PairingSidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "remoteCode.pairingView";

  private view: vscode.WebviewView | null = null;
  private state: RelayConnectionState = "disconnected";
  private pairingUrl = "";
  private qrSvg = "";

  constructor(private readonly handlers: PairingSidebarHandlers) {}

  async resolveWebviewView(webviewView: vscode.WebviewView): Promise<void> {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
    };

    webviewView.webview.onDidReceiveMessage((raw: unknown) => {
      const parsed = webviewActionSchema.safeParse(raw);
      if (!parsed.success) {
        return;
      }
      switch (parsed.data.type) {
        case "connect":
          void this.handlers.onConnect();
          break;
        case "disconnect":
          this.handlers.onDisconnect();
          break;
        case "regenerate":
          void this.handlers.onRegenerate();
          break;
        case "copy":
          void this.handlers.onCopyUrl();
          break;
      }
    });

    webviewView.onDidDispose(() => {
      if (this.view === webviewView) {
        this.view = null;
      }
    });

    await this.render();
  }

  async setData(state: RelayConnectionState, pairingUrl: string): Promise<void> {
    const urlChanged = this.pairingUrl !== pairingUrl;
    this.state = state;
    this.pairingUrl = pairingUrl;

    if (urlChanged && pairingUrl) {
      this.qrSvg = await QRCode.toString(pairingUrl, {
        type: "svg",
        margin: 1,
        width: 220,
      });
    } else if (!pairingUrl) {
      this.qrSvg = "";
    }

    await this.render();
  }

  private async render(): Promise<void> {
    if (!this.view) {
      return;
    }

    if (!this.qrSvg && this.pairingUrl) {
      this.qrSvg = await QRCode.toString(this.pairingUrl, {
        type: "svg",
        margin: 1,
        width: 220,
      });
    }

    const nonce = randomBytes(16).toString("base64");
    const isConnectedOrTrying =
      this.state === "connected" || this.state === "connecting" || this.state === "reconnecting";

    this.view.webview.html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body {
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      padding: 12px;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .title {
      font-weight: 600;
      font-size: 13px;
    }
    .badge {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .qr-box {
      background: #ffffff;
      color: #000000;
      padding: 10px;
      border-radius: 8px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 220px;
    }
    .qr-box svg {
      max-width: 100%;
      height: auto;
      display: block;
    }
    .hint {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      line-height: 1.4;
      margin: 0;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    button {
      cursor: pointer;
      border: none;
      border-radius: 4px;
      padding: 8px 12px;
      font-size: 12px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    button.secondary:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }
  </style>
</head>
<body>
  <div class="header">
    <span class="title">${escapeHtml(EXTENSION_BRAND.displayName)}</span>
    <span class="badge">${escapeHtml(STATE_DISPLAY[this.state])}</span>
  </div>
  <div class="qr-box">
    ${this.qrSvg || "<span>Gerando QR...</span>"}
  </div>
  <p class="hint">
    Escaneie o QR no celular. A chave E2E vai apenas no fragmento <code>#k=</code> e nunca é enviada ao servidor.
  </p>
  <div class="actions">
    ${
      isConnectedOrTrying
        ? '<button data-action="disconnect">Desconectar</button>'
        : '<button data-action="connect">Conectar ao Relay</button>'
    }
    <button class="secondary" data-action="copy">Copiar link de pareamento</button>
    <button class="secondary" data-action="regenerate">Gerar novo QR</button>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    for (const btn of document.querySelectorAll("button[data-action]")) {
      btn.addEventListener("click", () => {
        vscode.postMessage({ type: btn.getAttribute("data-action") });
      });
    }
  </script>
</body>
</html>`;
  }
}

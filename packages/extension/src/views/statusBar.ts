import * as vscode from "vscode";
import { EXTENSION_BRAND } from "../brand.js";
import type { RelayConnectionState } from "../transport/relayClient.js";

const STATE_LABELS: Record<RelayConnectionState, { icon: string; text: string; tooltip: string }> =
  {
    disconnected: {
      icon: "$(plug)",
      text: "Desconectado",
      tooltip: "Clique para abrir o pareamento do Remote Code",
    },
    connecting: {
      icon: "$(sync~spin)",
      text: "Conectando...",
      tooltip: "Conectando ao relay do Remote Code",
    },
    connected: {
      icon: "$(check)",
      text: "Conectado",
      tooltip: "Conectado ao relay com criptografia ponta a ponta",
    },
    reconnecting: {
      icon: "$(sync~spin)",
      text: "Reconectando...",
      tooltip: "Conexão perdida; tentando reconectar ao relay",
    },
  };

/**
 * Manages the VS Code StatusBarItem reflecting the relay connection state.
 */
export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;

  constructor(commandId = "remoteCode.pairingView.focus") {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = commandId;
    this.update("disconnected");
    this.item.show();
  }

  update(state: RelayConnectionState): void {
    const info = STATE_LABELS[state];
    this.item.text = `${info.icon} ${EXTENSION_BRAND.statusBarLabel}: ${info.text}`;
    this.item.tooltip = info.tooltip;
  }

  dispose(): void {
    this.item.dispose();
  }
}

import * as vscode from "vscode";
import { EXTENSION_BRAND } from "./brand.js";
import { PairingSecretStore } from "./core/secretStore.js";
import {
  buildRelayWsUrl,
  RelayClient,
  type RelayConnectionState,
  type RelayLogger,
} from "./transport/relayClient.js";
import { PairingSidebarProvider } from "./views/pairingSidebar.js";
import { StatusBarController } from "./views/statusBar.js";

function getConfiguredRelayUrl(): string {
  const config = vscode.workspace.getConfiguration("remoteCode");
  return config.get<string>("relayUrl") ?? "http://127.0.0.1:8787";
}

function createOutputLogger(channel: vscode.OutputChannel): RelayLogger {
  return {
    info: (msg) => {
      channel.appendLine(`[INFO] ${msg}`);
    },
    warn: (msg) => {
      channel.appendLine(`[WARN] ${msg}`);
    },
    error: (msg) => {
      channel.appendLine(`[ERROR] ${msg}`);
    },
  };
}

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel(EXTENSION_BRAND.outputChannel);
  const logger = createOutputLogger(outputChannel);
  const secretStore = new PairingSecretStore(context.secrets);
  const statusBar = new StatusBarController();

  let currentPairingUrl = "";
  let sidebar: PairingSidebarProvider | null = null;

  const syncUi = (state: RelayConnectionState): void => {
    statusBar.update(state);
    if (sidebar) {
      void sidebar.setData(state, currentPairingUrl);
    }
  };

  const relayClient = new RelayClient({
    logger,
    onStateChange: syncUi,
    onError: (err) => {
      void vscode.window.showWarningMessage(`${EXTENSION_BRAND.displayName}: ${err.message}`);
    },
  });

  const connect = async (): Promise<void> => {
    const relayUrl = getConfiguredRelayUrl();
    const session = await secretStore.getOrCreateSession(relayUrl);
    currentPairingUrl = session.pairingUrl;
    const wsUrl = buildRelayWsUrl(relayUrl, session.token);
    relayClient.connect(wsUrl);
    syncUi(relayClient.getState());
  };

  const disconnect = (): void => {
    relayClient.disconnect();
    syncUi(relayClient.getState());
  };

  const regeneratePairing = async (): Promise<void> => {
    const relayUrl = getConfiguredRelayUrl();
    const wasConnected = relayClient.getState() !== "disconnected";
    if (wasConnected) {
      relayClient.disconnect();
    }
    const session = await secretStore.regenerateSession(relayUrl);
    currentPairingUrl = session.pairingUrl;
    if (wasConnected) {
      relayClient.connect(buildRelayWsUrl(relayUrl, session.token));
    }
    syncUi(relayClient.getState());
  };

  const copyPairingUrl = async (): Promise<void> => {
    const relayUrl = getConfiguredRelayUrl();
    if (!currentPairingUrl) {
      const session = await secretStore.getOrCreateSession(relayUrl);
      currentPairingUrl = session.pairingUrl;
      syncUi(relayClient.getState());
    }
    await vscode.env.clipboard.writeText(currentPairingUrl);
    void vscode.window.showInformationMessage(
      "Link de pareamento copiado para a área de transferência."
    );
  };

  sidebar = new PairingSidebarProvider({
    onConnect: connect,
    onDisconnect: disconnect,
    onRegenerate: regeneratePairing,
    onCopyUrl: copyPairingUrl,
  });

  void secretStore.getOrCreateSession(getConfiguredRelayUrl()).then((session) => {
    currentPairingUrl = session.pairingUrl;
    syncUi(relayClient.getState());
  });

  context.subscriptions.push(
    outputChannel,
    statusBar,
    relayClient,
    vscode.window.registerWebviewViewProvider(PairingSidebarProvider.viewType, sidebar),
    vscode.commands.registerCommand("remoteCode.connect", connect),
    vscode.commands.registerCommand("remoteCode.disconnect", disconnect),
    vscode.commands.registerCommand("remoteCode.regeneratePairing", regeneratePairing),
    vscode.commands.registerCommand("remoteCode.copyPairingUrl", copyPairingUrl)
  );
}

export function deactivate(): void {
  // Disposables registered on context.subscriptions are cleaned up automatically.
}

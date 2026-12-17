import { expect, test } from "@playwright/test";
import {
  decryptPayload,
  encryptPayload,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
  parseClientMessage,
  PROTOCOL_VERSION,
  type IdeToClientMessage,
} from "@remote-code/protocol";

test("mobile E2E: pareamento, chat streaming, aprovação, modelo, comandos, terminal e tema", async ({
  page,
}) => {
  const key = await generateE2EKey();
  const token = generatePairingToken();
  const keyBase64Url = await exportE2EKey(key);

  const sendEncrypted = async (
    ws: { send: (data: string) => void },
    message: IdeToClientMessage
  ) => {
    const encrypted = await encryptPayload(key, JSON.stringify(message));
    ws.send(encrypted);
  };

  await page.routeWebSocket(/\/ws/, (ws) => {
    void sendEncrypted(ws, {
      v: PROTOCOL_VERSION,
      type: "INIT_STATE",
      activeAgentId: "antigravity",
      activeSessionId: "sess-e2e",
      activeModelId: "gemini-2.5",
      busy: false,
      agents: [
        {
          id: "antigravity",
          name: "Antigravity",
          detected: true,
          active: true,
          capabilities: {
            sendPrompt: true,
            attachImages: false,
            stopGeneration: true,
            listSessions: true,
            loadSession: true,
            newSession: true,
            listModes: false,
            setMode: false,
            listModels: true,
            setModel: false,
            userInteractions: true,
            vscodeCommands: true,
            terminal: true,
          },
        },
      ],
      messages: [],
    });

    ws.onMessage((raw) => {
      void (async () => {
        const text = typeof raw === "string" ? raw : raw.toString("utf8");
        const plaintext = await decryptPayload(key, text);
        const parsed = parseClientMessage(JSON.parse(plaintext));
        if (!parsed.success) {
          return;
        }

        const msg = parsed.data;
        switch (msg.type) {
          case "PING":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "PONG",
              ...(msg.ts !== undefined ? { ts: msg.ts } : {}),
            });
            break;

          case "SEND_PROMPT":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "STATE_UPDATE",
              busy: true,
            });
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "CHAT_MESSAGE",
              message: {
                id: "assistant-1",
                sessionId: "sess-e2e",
                role: "assistant",
                content: "Gerando resposta...",
                createdAt: new Date().toISOString(),
                status: "streaming",
              },
            });
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "INTERACTION_REQUEST",
              interactionId: "int-e2e",
              sessionId: "sess-e2e",
              kind: "approval",
              title: "Aplicar alteração de teste?",
            });
            break;

          case "INTERACTION_RESPONSE":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "CHAT_MESSAGE",
              message: {
                id: "assistant-1",
                sessionId: "sess-e2e",
                role: "assistant",
                content: "Alteração aprovada e aplicada!",
                createdAt: new Date().toISOString(),
                status: "done",
              },
            });
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "STATE_UPDATE",
              busy: false,
            });
            break;

          case "LIST_MODELS":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "MODELS_PAYLOAD",
              models: [
                {
                  id: "gemini-2.5",
                  label: "Gemini 2.5 Pro",
                  provider: "Google",
                },
              ],
              activeModelId: "gemini-2.5",
            });
            break;

          case "LIST_COMMANDS":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "COMMANDS_PAYLOAD",
              commands: [
                {
                  id: "workbench.action.files.saveAll",
                  title: "Salvar tudo",
                  category: "Arquivo",
                },
              ],
            });
            break;

          case "RUN_COMMAND":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "COMMAND_RESULT",
              commandId: msg.commandId,
              ok: true,
              output: "Comando executado com sucesso.",
            });
            break;

          case "TERMINAL_SEND":
            await sendEncrypted(ws, {
              v: PROTOCOL_VERSION,
              type: "TERMINAL_OUTPUT",
              terminalId: "term-1",
              chunk: "On branch main\n",
              exitCode: 0,
            });
            break;

          default:
            break;
        }
      })();
    });
  });

  // 1. Pairing via #k= fragment and verify hash cleanup
  await page.goto(`/?token=${encodeURIComponent(token)}#k=${keyBase64Url}`);
  await expect(page.getByText("Conectado (E2E)")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");

  // 2. Chat prompt -> streaming -> approval card -> done
  await page.getByLabel("Mensagem para o agente").fill("Olá agente");
  await page.getByRole("button", { name: "Enviar" }).click();

  await expect(page.getByText("Gerando resposta...")).toBeVisible();
  await expect(page.getByText("Aplicar alteração de teste?")).toBeVisible();
  await page.getByRole("button", { name: "Aprovar" }).click();
  await expect(page.getByText("Alteração aprovada e aplicada!")).toBeVisible();

  // 3. Model bottom sheet (guided by capabilities: listModels=true, setModel=false)
  await page.getByRole("button", { name: "Selecionar modelo" }).click();
  const dialog = page.getByRole("dialog", { name: "Modelo do agente" });
  await expect(dialog.getByText("Gemini 2.5 Pro")).toBeVisible();
  await expect(dialog.getByText(/Troca de modelo indisponível neste agente/)).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar" }).click();

  // 4. Commands & Terminal tab
  await page.getByRole("button", { name: "Comandos" }).click();
  await expect(page.getByRole("button", { name: "Salvar tudo" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Salvar tudo" }).first().click();
  await expect(page.getByText("Comando executado com sucesso.")).toBeVisible();

  await page.getByRole("tab", { name: "Terminal" }).click();
  await page.getByLabel("Comando de terminal").fill("git status");
  await page.getByRole("button", { name: "Executar" }).click();
  await expect(page.getByLabel("Saída do terminal")).toContainText("On branch main");

  // 5. Theme switching in Config
  await page.getByRole("button", { name: "Config" }).click();
  await page.getByLabel("Tema").selectOption("dark");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute("data-theme")))
    .toBe("dark");
  await page.getByLabel("Tema").selectOption("light");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute("data-theme")))
    .toBe("light");
});

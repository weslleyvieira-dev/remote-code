# Guia de Instalação e Pareamento

Este guia descreve como montar o ambiente local ou empacotar a extensão para uso com o **Remote Code**.

## Pré-requisitos

- **Node.js** LTS (`>= 22.0.0`) e **pnpm** (`>= 12`)
- **VS Code** (`>= 1.107.0`) com a extensão **Antigravity** (`google.google-antigravity`) instalada
- **Wrangler** (via dependências do workspace) para rodar o relay localmente

## 1. Build e empacotamento (VSIX)

Na raiz do repositório:

```powershell
pnpm install
pnpm build
pnpm --filter remote-code-extension package
```

O comando acima gera o arquivo `packages/extension/remote-code-extension-0.0.1.vsix`.

Para instalar o `.vsix` no VS Code:

1. Abra o VS Code e acesse a aba **Extensions** (`Ctrl+Shift+X`).
2. Clique em `...` (More Actions) → **Install from VSIX...**.
3. Selecione `packages/extension/remote-code-extension-0.0.1.vsix`.

## 2. Executar o Relay e o PWA localmente

Em desenvolvimento, o relay Cloudflare roda localmente com `wrangler dev` (porta `8787`) e o PWA roda com `vite dev` (com proxy `/ws` → `ws://127.0.0.1:8787`):

```powershell
# Terminal 1: Relay local
pnpm --filter @remote-code/relay dev

# Terminal 2: PWA local
pnpm --filter @remote-code/pwa dev
```

Em produção, o Worker do relay também serve os arquivos estáticos de `packages/pwa/dist` via `[assets]`.

## 3. Configurar e parear o celular

1. No VS Code, configure `remoteCode.relayUrl` (padrão local: `http://127.0.0.1:8787`).
2. Abra a view **Remote Code → Pareamento** na Activity Bar do VS Code.
3. Clique em **Conectar ao Relay**.
4. Leia o **QR Code** no celular ou copie o link com o comando **Remote Code: Copiar link de pareamento**.
   - O link tem o formato `https://<relay>/?token=<id-da-sala>#k=<chave-e2e>`.
   - A chave AES-GCM trafega apenas no fragmento `#k=`, nunca vai para o servidor e é removida da barra de endereço após o pareamento.
5. Para revogar todos os dispositivos pareados, execute **Remote Code: Gerar novo QR de pareamento** no VS Code.

## 4. Instalar o PWA no celular

- **Android (Chrome):** abra o link de pareamento e toque em **Instalar aplicativo** (ou menu `⋮` → *Adicionar à tela inicial*).
- **iOS (Safari):** abra o link de pareamento, toque em **Compartilhar** e selecione **Adicionar à Tela de Início**.

## 5. Segurança: allowlist de comandos e terminal

Por segurança, comandos do VS Code e do terminal só executam se estiverem nas allowlists configuráveis em Settings:

- `remoteCode.allowedCommands`: comandos do VS Code visíveis na paleta remota.
- `remoteCode.confirmCommands`: comandos da allowlist que exigem confirmação explícita no celular.
- `remoteCode.allowedTerminalCommands`: prefixos permitidos no terminal remoto (metacaracteres como `;`, `&&`, `||`, `|` são bloqueados).

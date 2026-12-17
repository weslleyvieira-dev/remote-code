# Plano: piloto Remote Code (somente Antigravity)

> Nome provisório ("codinome"): **Remote Code**. O nome final faz parte das definições de identidade visual pendentes (§7).

## 1. Resumo executivo

**Escopo do piloto:** controlar o **Antigravity** no VS Code local pelo celular. Isso cobre:
- enviar prompts e acompanhar a resposta em tempo real;
- trocar de modo/agente e de modelo;
- aprovar ou rejeitar passos;
- gerenciar sessões;
- executar comandos básicos do VS Code.

**Três entregas:**

| # | Entrega | Descrição |
|---|---|---|
| 1 | **Extensão VS Code** | Conecta o VS Code ao relay, integra o Antigravity e expõe comandos do VS Code |
| 2 | **PWA (site)** | React + Vite, mobile-first, temas claro/escuro, instalável |
| 3 | **Relay Cloudflare** | Worker + Durable Objects: faz o pareamento e o roteamento WebSocket, e também hospeda o PWA |

**Decisões tomadas:**

| Tema | Decisão |
|---|---|
| Conexão | **Cloudflare** (relay próprio, desde o início) |
| Modo headless / outras IAs | **Fica para depois** (backlog, §10) |
| IAs no piloto | **Somente Antigravity** |
| Front-end | **React + Vite** (recomendado, ver nota) |

> [!NOTE]
> **Por que React + Vite em vez de Next.js:** o PWA é 100% cliente (WebSocket + estado local) e não precisa de SSR nem de rotas de servidor. Com Vite, o build é estático e é servido direto pelo Worker (static assets), com setup mínimo e PWA via `vite-plugin-pwa`. O Next na Cloudflare exige o adapter OpenNext e adiciona complexidade sem ganho aqui. Se você preferir Next mesmo assim, a arquitetura não muda: só o pacote `pwa`.

**Cronograma estimado: ~4 semanas**

| Fase | Entrega | Estimativa |
|---|---|---|
| 0 | Spike: validar a integração com o Antigravity | 2–3 dias |
| 1 | Fundação: monorepo, protocolo, tokens de tema e placeholders de marca | 2–3 dias |
| 2 | Relay Cloudflare + pareamento + E2E | 3–4 dias |
| 3 | Extensão: núcleo + adapter Antigravity | 1 semana |
| 4 | PWA: chat, sessões, aprovações, troca de modo/modelo, temas | 1 semana |
| 5 | Comandos do VS Code + terminal + anexos | 3 dias |
| 6 | Polimento, testes, deploy e empacotamento do VSIX | 3 dias |

---

## 2. Arquitetura

```mermaid
flowchart LR
  subgraph CF["Cloudflare (1 Worker)"]
    S["Static assets: PWA"]
    R["Durable Object: Room por token"]
  end
  P["Celular: PWA"] -- "HTTPS" --> S
  P -- "WSS role=client (E2E)" --> R
  E["VS Code: Extensão"] -- "WSS de saída role=ide (E2E)" --> R
  E -- "comandos + exports + transcripts" --> A["Extensão Antigravity"]
```

- A extensão abre uma conexão **de saída** para o relay, então não é preciso abrir portas nem configurar rede (mesmo modelo da Remote Agent Bridge).
- O relay é um **roteador efêmero**: uma sala por token de pareamento e nada persistido. O conteúdo é **criptografado ponta a ponta**, então o relay não consegue lê-lo.

### Monorepo (`c:\Users\wesll\Projects\remote-code`)

```
remote-code/
├─ packages/
│  ├─ protocol/     # tipos + schemas zod das mensagens, versionados
│  ├─ extension/    # extensão VS Code (TS + esbuild)
│  │  ├─ src/core/       # Bridge, Auth/Pairing, Crypto, Logger
│  │  ├─ src/transport/  # RelayClient (wss, reconexão com backoff)
│  │  ├─ src/adapters/   # AgentAdapter + antigravity/ (único no piloto)
│  │  ├─ src/ide/        # comandos VS Code, terminal, estado do workspace
│  │  └─ src/views/      # sidebar com QR code + status bar
│  ├─ pwa/          # React 19 + Vite + TS + Tailwind v4 + Zustand + vite-plugin-pwa
│  └─ relay/        # Cloudflare Worker + Durable Objects (wrangler)
├─ docs/            # capabilities.md, branding.md, protocol.md
└─ pnpm-workspace.yaml
```

> [!TIP]
> A interface `AgentAdapter` já nasce genérica. Assim, adicionar Copilot, Claude ou Codex no futuro significa apenas criar novos adapters, sem mexer no PWA nem no relay.

---

## 3. Integração com o Antigravity

Esta seção vem da análise do VSIX da Remote Agent Bridge, cruzada com o que precisa ser validado no spike.

| Operação | Mecanismo | Status |
|---|---|---|
| Enviar prompt | `antigravity.sendPromptToAgentPanel` / `antigravity.agent.submitPrompt`; fallback `antigravity.addContext` + `antigravity.triggerSend` | Usado pela referência |
| Nova conversa | `antigravity.startNewConversation` / `antigravity.agent.newChat` | Usado pela referência |
| Focar o painel | `antigravity.panel.focus`, `antigravity.toggleChatFocus` | Usado pela referência |
| Aceitar/rejeitar passo | `antigravity.dynamic.acceptAgentStep` / `rejectAgentStep` | Usado pela referência |
| Responder perguntas/permissões | RPC local `HandleCascadeUserInteraction` | Usado pela referência |
| Streaming da resposta | Watcher do `transcript.jsonl` em `~/.gemini/antigravity/brain/<id>/`, e/ou RPC `GetCascadeTrajectorySteps` | Usado pela referência |
| Listar/carregar sessões | Diretórios do `brain` + RPC `GetAllCascadeTrajectories` | Usado pela referência |
| **Trocar modelo** | A investigar: comando, setting ou campo de config da cascade via RPC | **Spike** |
| **Trocar modo/agente** (Planning/Fast, workflows `/`, skills, subagents) | A investigar: comandos, prefixos de prompt ou RPC | **Spike** |
| Uso de tokens/métricas | Dados da trajetória | Spike |

> [!IMPORTANT]
> **Acesso ao RPC local só por caminhos oficiais.** A referência obtém a porta e o token CSRF do servidor do Antigravity de duas formas:
> - pelos `exports` públicos da extensão `google.google-antigravity`;
> - como fallback, lendo a linha de comando de outro processo (`--csrf_token`).
>
> Vamos usar **apenas os `exports` e os comandos expostos**. Não vamos extrair credenciais de processos. Se algum recurso não estiver disponível por esses caminhos, ele aparece como "não suportado" na UI, via `capabilities()`.

> [!WARNING]
> Esses comandos e RPCs **não são documentados** e podem mudar quando o Antigravity for atualizado. Para reduzir o risco:
> - ao iniciar, a extensão verifica o que está disponível com `vscode.commands.getCommands()` e com os exports;
> - o adapter só oferece o que encontrou;
> - os testes de fumaça vão em `docs/capabilities.md`.

---

## 4. Protocolo (resumo)

O protocolo usa mensagens JSON validadas com zod, com campo de versão `v: 1`. Os nomes foram herdados da referência e estendidos para o que falta:

- **Estado:** `INIT_STATE`, `STATE_UPDATE`, `AGENTS_UPDATE`, `CAPABILITIES`
- **Chat:** `SEND_PROMPT` (texto + imagens + modo + modelo), `STOP`, `CHAT_MESSAGE`, `AGENT_PROGRESS`, `PROMPT_RESULT`
- **Modo/modelo (novo):** `LIST_MODES`/`MODES_PAYLOAD`, `SET_MODE`, `LIST_MODELS`/`MODELS_PAYLOAD`, `SET_MODEL`
- **Sessões:** `GET_SESSIONS`/`SESSIONS_PAYLOAD`, `LOAD_SESSION`, `NEW_SESSION`, `RESET_TO_LIVE_SESSION`
- **Aprovações:** `INTERACTION_REQUEST`, `INTERACTION_RESPONSE`, `INTERACTION_RESOLVED`
- **VS Code (novo):** `LIST_COMMANDS`, `RUN_COMMAND`, `TERMINAL_SEND`, `TERMINAL_OUTPUT`, `WORKSPACE_INFO`
- **Infra:** `PING`/`PONG`, `ERROR`

---

## 5. Extensão VS Code

- **Ativação:** ao iniciar, a extensão conecta ao relay (URL configurável em `remoteCode.relayUrl`).
- **Status bar:** mostra `● Online / Offline` e abre o menu rápido (copiar link, mostrar QR, reconectar, revogar dispositivos, pausar).
- **Sidebar (Activity Bar):**
  - QR code de pareamento;
  - lista de dispositivos conectados;
  - status do Antigravity (detectado e quais capacidades estão disponíveis).
- **Comandos:** `Remote Code: Show QR`, `Copy Mobile Link`, `Reconnect`, `Revoke Devices`, `Pause/Resume`.
- **Settings:** `relayUrl`, `commandAllowlist`, `requireConfirmFor` e `autoConnect`.
- **Segurança:** o token e a chave E2E ficam no `SecretStorage` do VS Code.
- **Requisitos:** VS Code ≥ 1.107 e extensão do Antigravity instalada.

## 6. PWA

**Telas:**

```mermaid
flowchart TD
  P["Pareamento (QR / link)"] --> C["Chat"]
  C --> M["Bottom sheet: Modo/Agente + Modelo"]
  C --> S["Sessões"]
  C --> A["Cards de aprovação"]
  C --> K["Comandos VS Code / Terminal"]
  C --> G["Configurações: tema, conexão, dispositivo"]
```

- **Header:** status da conexão, workspace e um chip `Antigravity · Modo · Modelo` que abre o bottom sheet de troca.
- **Chat:** streaming em markdown, blocos de pensamento e de ferramentas recolhíveis, highlight de código, botão Stop.
- **Composer:** texto, anexo pela câmera/galeria e atalhos `/new`, `/model`, `/mode`, `/cmd`.
- **Aprovações:** cards fixos com Aprovar/Rejeitar ou opções de resposta.
- **Navegação:** tab bar inferior (Chat · Sessões · Comandos · Ajustes), alvos de toque ≥ 44px e safe-areas do iOS.
- **Tema:** claro, escuro ou sistema. Usa tokens CSS (`--bg`, `--surface`, `--fg`, `--muted`, `--accent`, `--success`, `--warning`, `--danger`) via `data-theme`, guarda a escolha em `localStorage` e atualiza `theme-color` dinamicamente.
- **PWA:**
  - manifest com `display: standalone` e ícones maskable;
  - service worker com cache do shell;
  - reconexão automática e fila de prompts enquanto estiver offline.

---

## 7. Identidade visual (pendente: definir antes da Fase 6)

> [!IMPORTANT]
> Estas definições são **necessárias** e ainda não foram feitas. Até lá, o desenvolvimento usa **placeholders** (nome "Remote Code", ícone genérico e paleta neutra) centralizados em um único lugar, para a troca ser trivial.

| Item | O que definir | Onde é usado |
|---|---|---|
| **Nome** | Nome do produto, nome da extensão (`displayName`), ID da extensão (`publisher.name`), domínio/subdomínio do relay e o `short_name` do PWA (até ~12 caracteres) | `package.json` da extensão, manifest do PWA, Marketplace, títulos |
| **Logo** | Ícone principal (SVG vetorial) e uma variação monocromática | Veja os formatos abaixo |
| **Paleta de cores** | Cor primária/de destaque e neutros para os temas **claro e escuro** (fundo, superfície, texto, texto secundário, bordas), cores semânticas (sucesso, alerta, erro, info) com contraste WCAG AA nos dois temas, e a cor do `theme-color`/splash | Tokens CSS do PWA, banner do Marketplace (`galleryBanner.color`), ícones |
| **Tipografia** (opcional) | Fonte de interface e fonte monoespaçada para código | PWA |

**Formatos do logo:**
- Extensão: 128×128 PNG (Marketplace).
- Activity Bar: SVG monocromático de 24×24.
- PWA: 192 e 512 PNG, versões *maskable*, `apple-touch-icon` 180×180, favicon e splash/screenshots do manifest.

**Responsável:** dono do projeto (ou um designer). Checklist em [branding.md](./branding.md); os arquivos ficam em `packages/*/assets/`.

---

## 8. Fases detalhadas

### Fase 0: Spike Antigravity (2–3 dias)
- [x] Listar `getCommands()` filtrando por `antigravity.` e inspecionar os `exports` de `google.google-antigravity`.
- [x] Validar: enviar prompt, ler o stream (transcript ou RPC), nova sessão, carregar sessão, aceitar/rejeitar passo, responder perguntas.
- [x] **Investigar como trocar modelo e modo/agente.** Se não houver caminho oficial, documentar a limitação.
- [x] Entregável: [capabilities.md](./capabilities.md) com uma matriz real (✅ / ⚠️ / ❌).

> **Resumo da Fase 0:**
> - **O que foi feito:** inspeção oficial do `google.google-antigravity` (`1.14.0`) no VS Code `1.151.0` via `spike/antigravity-inspector`, gerando `spike-inspection.json`, `spike-validation.json`, `spike-model-mode.json` e a matriz real em [capabilities.md](./capabilities.md).
> - **Decisões tomadas:** usar exclusivamente os `exports` públicos (`port` + `csrfToken` via Connect-RPC HTTP em `127.0.0.1`), os comandos `antigravity.*` confirmados e o watcher em `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl`.
> - **Limitações:** não há comando ou RPC oficial para trocar modo (`Planning`/`Fast`, marcado `❌`) nem comando/RPC dedicado `SetCascadeModel` (`404`; listagem de modelos via `GetCascadeModelConfigData` funciona com HTTP 200, e troca programática fica `⚠️` condicionada a `SendUserCascadeMessage`). Itens dependentes de chat/aprovação ativos (`GetCascadeTrajectorySteps`, `HandleCascadeUserInteraction`, anexo de imagem) ficaram `⚠️` para validação na Fase 3.

### Fase 1: Fundação (2–3 dias)
- [x] Monorepo pnpm, TS strict, ESLint/Prettier, Vitest.
- [x] `protocol` com schemas zod e testes.
- [x] Tokens de tema (claro/escuro) e um arquivo único de marca com placeholders.

> **Resumo da Fase 1:**
> - **O que foi feito:** monorepo `pnpm` (`protocol`, `extension`, `pwa`, `relay`) com TS `strict`, ESLint sem `any`, Prettier, Vitest e scripts raiz; protocolo v1 com schemas Zod em `packages/protocol` e [docs/protocol.md](./protocol.md); tokens CSS claro/escuro (`--bg`, `--surface`, `--border`, `--fg`, `--muted`, `--accent`, `--accent-fg`, `--success`, `--warning`, `--danger`, `--info`), helpers de tema (`light`/`dark`/`system` + `theme-color`) e arquivos únicos de marca placeholder (`packages/pwa/src/theme/brand.ts` e `packages/extension/src/brand.ts`).
> - **Decisões tomadas:** escopo do ESLint `strictTypeChecked` restrito a `packages/**/*.ts(x)`, `*.md` ignorado no Prettier para preservar docs existentes, e separação estrita de dependências entre pacotes (sem imports cruzados entre `extension`, `pwa` e `relay`).
> - **Limitações:** identidade visual definitiva (nome, logo e paleta final) permanece como placeholder até a Fase 6, conforme §7.

### Fase 2: Relay Cloudflare (3–4 dias)
- [x] Worker com rotas `/ws?token&role=ide|client`, Durable Object `Room` com Hibernation API, heartbeat e limite de clientes por sala.
- [x] Rate limit, tamanho máximo de mensagem e expiração de salas ociosas.
- [x] E2E:
  - chave AES-GCM gerada pela extensão;
  - a chave vai no fragmento `#k=` do link/QR, que não chega ao servidor;
  - os payloads são cifrados nas duas pontas.
- [x] Servir o build do PWA como static assets no mesmo Worker. Deploy com `wrangler`.

> **Resumo da Fase 2:** Implementados o Worker `/ws?token&role=ide|client` e `/health`, o Durable Object `Room` com WebSocket Hibernation API (1 IDE + até 5 clientes por sala, heartbeat `ping`/`pong`, limite de 256 KiB por mensagem, rate limit de 100 msgs/10s por socket e expiração ociosa de 30 min via `alarm()`), a criptografia E2E `AES-GCM` 256 bits com chave restrita ao fragmento `#k=` em `@remote-code/protocol` (com wrappers em `extension` e `pwa`) e a configuração de `[assets]` em `packages/relay/wrangler.toml` apontando para `../pwa/dist` (`ASSETS` binding + SPA fallback). **Decisões:** centralizar a criptografia Web Crypto em `@remote-code/protocol` para evitar duplicação entre extensão e PWA; manter rate limit em `WeakMap` por socket. **Limitações / Verificação manual pendente:** `packages/pwa/dist` será gerado na Fase 4 (build Vite do PWA) e o `wrangler deploy` em produção não foi executado conforme regra de segurança do `AGENTS.md` §2 (aguarda autorização explícita).

### Fase 3: Extensão + adapter Antigravity (1 semana)
- [x] `RelayClient` com reconexão (backoff exponencial), status bar, sidebar com QR e `SecretStorage`.
- [x] `AgentAdapter` (interface genérica) + `AntigravityAdapter`:
  - `detect`, `capabilities` e `sendPrompt`;
  - `listSessions`, `loadSession` e `newSession`;
  - `resolveInteraction`;
  - `listModes`, `setMode`, `listModels` e `setModel` (conforme o resultado do spike).
- [x] Watcher incremental do `transcript.jsonl`: lê só o que foi acrescentado e converte para `Message`.

> **Resumo da Fase 3:** Implementados `RelayClient` (reconexão com backoff exponencial e heartbeat `ping`/`pong`), `PairingSecretStore` (persistência e rotação no `SecretStorage` com validação `zod`), `StatusBarController` e `PairingSidebarProvider` (QR SVG + ações de pareamento), a interface genérica `AgentAdapter`, o `AntigravityAdapter` com `AntigravityRpcClient` (restritos aos comandos `antigravity.*` e `exports` oficiais validados na Fase 0) e o `TranscriptWatcher` + `parseTranscriptLine` para leitura incremental de `transcript.jsonl` com tolerância a linhas parciais/corrompidas. **Decisões:** isolar acesso ao VS Code e `fetch` atrás de interfaces injetáveis (`AntigravityHost`, `WebSocketLike`, `SecretStorageLike`) para viabilizar testes unitários em Vitest; manter `listModes`/`setMode`/`setModel`/`attachImages` como `false` em `capabilities()` conforme matriz da Fase 0. **Limitações / Verificação manual pendente:** testar no Extension Development Host (`F5`) a sidebar com QR, envio real de prompt, troca de sessão, aprovação/rejeição de mudanças e streaming real do `transcript.jsonl`.

### Fase 4: PWA (1 semana)
- [x] Pareamento por QR/link, persistência do dispositivo e tela de reconexão.
- [x] Chat com streaming, Stop e anexos de imagem.
- [x] Bottom sheet de modo/modelo, guiado por `capabilities`.
- [x] Sessões e cards de aprovação.
- [x] Temas claro/escuro/sistema, manifest e service worker.

> **Resumo da Fase 4:** Implementado o PWA mobile-first em React 19 + Vite + Tailwind v4 + Zustand: pareamento por QR/link (`#k=` fora do histórico e persistido no `localStorage`), reconexão automática com fila offline e E2E AES-GCM (`connectionStore`), chat com streaming em Markdown/Shiki, botão **Parar** e anexos de imagem (`chatStore` + `ChatView`), bottom sheets de modo/modelo guiados por `capabilities` (`ModeModelBar`), gestão de sessões + **Voltar para conversa ativa** (`SessionsView`), cards inline de aprovação/permissão/pergunta (`InteractionCards`), temas claro/escuro/sistema via tokens CSS (`ThemeSelector`), `manifest.webmanifest` e service worker via `vite-plugin-pwa`. **Decisões:** usar `codeToTokens` do `shiki` para evitar `dangerouslySetInnerHTML`; manter controles indisponíveis desabilitados com dica explícita segundo `capabilities()`. **Limitações / Verificação manual pendente:** testar instalação do PWA (Android Chrome e iOS Safari), fluxo completo conectado ao Antigravity e contraste visual em viewport ~390×844 nos dois temas.

### Fase 5: Comandos do VS Code (3 dias)
- [x] Paleta remota: busca nos comandos e execução restrita à **allowlist**, com confirmação para ações sensíveis.
- [x] Atalhos rápidos configuráveis (salvar tudo, rodar task, git, abrir arquivo).
- [x] Terminal: enviar comando e ver a saída (Shell Integration API).

> **Resumo da Fase 5:** Implementados `CommandRunner` (`remoteCode.allowedCommands` e `remoteCode.confirmCommands` validados com `zod`) e `TerminalRunner` (`remoteCode.allowedTerminalCommands` via Shell Integration API com bloqueio de metacaracteres de shell) na extensão, além da aba **Comandos** no PWA (`commandsStore`, `CommandsView`, `quickShortcuts` persistidos em `localStorage` com `BottomSheet` de configuração/confirmação, e `TerminalPanel`). **Decisões:** exigir allowlist e confirmação no lado da extensão além da UI do PWA; isolar APIs do VS Code atrás de `CommandHost` e `TerminalHost` para testes unitários. **Limitações / Verificação manual pendente:** ligar o roteamento completo das mensagens `LIST_COMMANDS`/`RUN_COMMAND`/`TERMINAL_SEND` ao `RelayClient` na extensão e testar execução real via Shell Integration no Extension Development Host (`F5`).

### Fase 6: Polimento e entrega (3 dias)
- [x] Aplicar a identidade visual final (§7) *(dispensada pelo dono do projeto neste piloto; mantidos os placeholders centralizados)*.
- [x] Acessibilidade (contraste nos dois temas, foco, ARIA) e Lighthouse PWA ≥ 90.
- [x] Testes E2E com Playwright (viewport mobile) e adapter mock.
- [x] `vsce package` (VSIX), README e guia de instalação/pareamento.

> **Resumo da Fase 6:** Concluídos todos os itens da Fase 6: foco visível (`:focus-visible`), semântica ARIA (`tablist`/`tab`), metadados Lighthouse PWA, teste automatizado de contraste WCAG AA (`>= 4.5:1`) nos dois temas, suíte E2E mobile (`390×844`) em Playwright com WebSocket cifrado E2E mockado, empacotamento VSIX via `@vscode/vsce` (`remote-code-extension-0.0.1.vsix`), [README.md](../README.md) e [guia de instalação e pareamento](installation-and-pairing.md). Por decisão do dono do projeto, a identidade visual definitiva foi dispensada nesta etapa, mantendo os placeholders centralizados em `brand.ts`, `tokens.css` e `assets/`.

---

## 9. Verificação

- **Automatizada:**
  - Vitest: protocolo, cripto e parser de transcript com fixtures anonimizadas;
  - Playwright: pareamento, chat, troca de tema e troca de modo/modelo com um mock;
  - teste de integração do relay com `wrangler dev`.
- **Manual:**
  - checklist do Antigravity (prompt, stream, sessão, aprovação, modo, modelo);
  - instalação do PWA no Android Chrome e no iOS Safari;
  - perda de rede e reconexão;
  - uso fora da rede local (4G).

## 10. Riscos e backlog

| Risco | Mitigação |
|---|---|
| Comandos/RPC internos do Antigravity mudam | Detecção de capacidades na inicialização, adapter isolado, testes de fumaça |
| Troca de modelo/modo sem caminho oficial | Mostrar como indisponível e reavaliar a cada versão do Antigravity |
| Controle remoto da máquina | E2E, allowlist, confirmação, revogação de dispositivos, botão de pausa |
| Limites do plano gratuito da Cloudflare | Hibernation API e mensagens compactas; monitorar o uso |

**Backlog (pós-piloto):**
- adapters Copilot, Claude Code, Codex, Cline/Roo/Continue;
- modo headless (CLI/SDK);
- Web Push para aprovações pendentes;
- modo LAN sem nuvem;
- visualizador de diffs e arquivos.

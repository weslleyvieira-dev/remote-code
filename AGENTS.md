# AGENTS.md

Diretrizes para agentes de IA que desenvolvem este projeto de forma autônoma. Leia este arquivo **inteiro** antes de qualquer alteração.

## 1. Contexto

**Remote Code** *(nome provisório)* permite controlar, pelo celular, o VS Code local e o agente **Antigravity**. Usuários finais e documentação falam **PT-BR**.

O projeto tem três entregas:

1. **Extensão VS Code** (`packages/extension`): conecta ao relay e integra o Antigravity.
2. **PWA** (`packages/pwa`): React + Vite, mobile-first, temas claro/escuro.
3. **Relay** (`packages/relay`): Cloudflare Worker + Durable Objects. Roteia WebSocket com E2E e hospeda o PWA.

Os três compartilham tipos via `packages/protocol`.

### Fontes da verdade (consulte nesta ordem)

1. [docs/implementation-plan.md](docs/implementation-plan.md): escopo, arquitetura, fases e checklists.
2. [docs/capabilities.md](docs/capabilities.md): o que realmente funciona no Antigravity.
3. [docs/branding.md](docs/branding.md): identidade visual (pendente; use placeholders).
4. Este arquivo: como trabalhar.

Se o código e os docs divergirem, **corrija o que estiver errado e registre no commit**. Nunca ignore a divergência.

---

## 2. Escopo: regras rígidas

- **Piloto = somente Antigravity.** Não implemente adapters de Copilot, Claude, Codex, Cline, Roo ou Continue. Também ficam fora o modo headless (CLI/SDK), o modo LAN, o Web Push e o visualizador de diffs, que estão no backlog do plano.
- A interface `AgentAdapter` deve ser **genérica**, para receber novas IAs no futuro sem mudar o PWA nem o relay. Não crie abstrações extras "para o futuro" além dela.
- **Nenhum gasto de dinheiro nem ação irreversível:** não faça deploy em produção, não publique no Marketplace e não crie recursos pagos sem pedido explícito do usuário.
- **Não defina a marca:** nome, logo e paleta finais são decisão do dono do projeto (§8).

---

## 3. Fluxo de trabalho autônomo

1. **Escolha a próxima tarefa:** é o primeiro item `- [ ]` da fase atual em `docs/implementation-plan.md`. Respeite a ordem das fases, porque cada fase depende da anterior.
2. **Planeje pequeno:** cada entrega deve ser uma mudança coesa e revisável, idealmente menos de ~400 linhas.
3. **Implemente + teste** (§6).
4. **Verifique:** rode `pnpm lint`, `pnpm typecheck` e `pnpm test`. Todos precisam passar.
5. **Atualize os docs:**
   - marque `- [x]` no plano;
   - atualize `capabilities.md` quando testar algo do Antigravity;
   - atualize `docs/protocol.md` quando mudar mensagens.
6. **Commit** (§9). Faça push para `origin/main` ao final de cada item concluído e verificado.
7. **Ao concluir uma fase,** escreva um resumo curto no final da seção da fase no plano: o que foi feito, decisões tomadas e limitações.

### Quando parar e perguntar ao usuário

- Requisito ambíguo que muda arquitetura, protocolo ou UX de forma relevante.
- Algo exige credenciais, contas, domínios, deploy ou custo.
- Um recurso do Antigravity só seria possível violando as regras de segurança (§7).
- Você falhou 3 vezes seguidas na mesma tarefa.

Nos demais casos, **decida, siga em frente e registre a decisão** no commit e no resumo da fase.

---

## 4. Arquitetura e estrutura

```
remote-code/
├─ packages/
│  ├─ protocol/   # tipos + schemas zod (fonte única das mensagens)
│  ├─ extension/  # src/{core,transport,adapters,ide,views}
│  ├─ pwa/        # src/{app,components,features,stores,lib,theme}
│  └─ relay/      # src/{index.ts,room.ts}
├─ docs/
└─ AGENTS.md
```

- **Dependências entre pacotes:** `extension`, `pwa` e `relay` dependem só de `protocol`. Nunca importe um pacote de aplicação dentro de outro.
- **O relay é burro:** ele não interpreta payloads (eles são cifrados). Só faz roteamento por sala, heartbeat e limites.
- **Isolamento do Antigravity:** todo acesso fica em `packages/extension/src/adapters/antigravity/`. Nenhum outro módulo chama comandos `antigravity.*` diretamente.
- **A UI segue `capabilities()`:** se o adapter não suporta algo, o PWA desabilita o controle e mostra uma dica. Nunca esconda erros.

---

## 5. Stack e convenções

| Área | Padrão |
|---|---|
| Gerenciador | **pnpm** workspaces; Node LTS |
| Linguagem | TypeScript `strict` em todos os pacotes; proibido `any` sem comentário justificando |
| Extensão | `vscode` API ≥ 1.107, bundle com esbuild, `ws` para WebSocket |
| PWA | React 19, Vite, Tailwind v4 (tokens CSS), Zustand, `vite-plugin-pwa`, `react-markdown` + `shiki` |
| Relay | Cloudflare Workers + Durable Objects (Hibernation API), `wrangler` |
| Validação | zod em **todas** as fronteiras (mensagens recebidas, settings, arquivos lidos) |
| Testes | Vitest (unitário/integração), Playwright (E2E mobile) |
| Lint/format | ESLint + Prettier, sem warnings |

**Scripts esperados na raiz:** `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm test:e2e`. Se ainda não existirem, crie-os na Fase 1.

### Código

- **Idioma:** código, identificadores e comentários em **inglês**. Textos da UI, docs e mensagens de commit em **PT-BR**.
- **Funções pequenas e puras** sempre que possível. Isole os efeitos colaterais (VS Code API, rede, fs) atrás de interfaces que possam ser mockadas.
- **Erros:** nunca engula exceções. Registre com o logger da extensão (OutputChannel) e propague como `ERROR` pelo protocolo quando o usuário precisar saber.
- **Dependências:** prefira poucas e mantidas. Justifique cada dependência nova no commit.
- **Sem refatorações fora do escopo** da tarefa atual.

### Protocolo

- Todas as mensagens são definidas em `packages/protocol` com zod e têm o campo `v` (versão).
- Mensagem nova ou alterada exige três coisas: schema + teste + atualização de `docs/protocol.md`.
- Mudança incompatível exige incrementar `v` e manter compatibilidade com a versão anterior durante o piloto.

---

## 6. Testes e Definition of Done

Uma tarefa só está **concluída** quando:

- [ ] `pnpm lint`, `pnpm typecheck` e `pnpm test` passam.
- [ ] Há testes para a lógica nova:
  - parsers de transcript com fixtures **anonimizadas** em `__fixtures__/`;
  - schemas do protocolo;
  - criptografia (ida e volta, chave errada falha);
  - roteamento do relay (com `wrangler dev` / Miniflare).
- [ ] Mudanças de UI funcionam em viewport mobile (~390×844), nos **dois temas** e com contraste AA.
- [ ] Os docs relevantes foram atualizados (§3, passo 5).
- [ ] Não há `console.log` de depuração, código comentado nem TODO sem issue/explicação.

**O que não for testável automaticamente** (integração real com o Antigravity, instalação do PWA no celular) precisa ser descrito como um passo de verificação manual no resumo da fase, com o resultado esperado.

---

## 7. Segurança: inegociável

- **Antigravity só por caminhos oficiais:** use os comandos listados por `vscode.commands.getCommands()` e os `exports` públicos da extensão `google.google-antigravity`.
  - **É proibido** ler linhas de comando de outros processos, extrair tokens CSRF, injetar código em outras extensões ou interceptar tráfego.
  - Se não houver caminho oficial, marque ❌ em `capabilities.md` e mostre o recurso como indisponível na UI.
- **E2E obrigatório:** todo payload entre extensão e PWA é cifrado (AES-GCM). A chave trafega apenas no fragmento `#` do link/QR e nunca vai para o servidor nem para logs.
- **Segredos:** use `SecretStorage` na extensão e `wrangler secret` no relay.
  - Nunca faça commit de tokens, chaves, `.env` ou `.dev.vars`.
  - Nunca registre conteúdo de prompts ou respostas em logs.
- **Comandos do VS Code e terminal:** só rodam se estiverem na **allowlist** configurável. Ações destrutivas exigem confirmação no celular.
- **Relay:**
  - rate limit;
  - tamanho máximo de mensagem;
  - expiração de salas ociosas;
  - limite de clientes por sala;
  - token de pareamento com ≥ 256 bits.
- **Entradas externas:** valide tudo o que vem da rede ou do disco com zod antes de usar.

---

## 8. UI/UX e marca

- **Mobile-first:**
  - alvos de toque ≥ 44px;
  - safe-areas do iOS (`env(safe-area-inset-*)`);
  - tab bar inferior;
  - bottom sheets para seleções.
- **Temas:** claro, escuro ou sistema.
  - Use **apenas tokens CSS** (`--bg`, `--surface`, `--border`, `--fg`, `--muted`, `--accent`, `--accent-fg`, `--success`, `--warning`, `--danger`, `--info`) aplicados via `data-theme`.
  - **É proibido usar cores hardcoded** em componentes.
  - Atualize o `theme-color` dinamicamente.
- **Acessibilidade:** HTML semântico, `aria-*` em controles customizados, foco visível e suporte a `prefers-reduced-motion`.
- **Marca:**
  - nome, logo e paleta ainda **não estão definidos** (veja `docs/branding.md`);
  - use placeholders centralizados em **um único arquivo** por pacote (ex.: `packages/pwa/src/theme/brand.ts`, `packages/extension/src/brand.ts`) e em `assets/`;
  - não invente identidade visual final.
- **Feedback visível:** estados de conexão, carregamento e erro sempre aparecem na tela. O app funciona offline mostrando "reconectando" e enfileira prompts.

---

## 9. Git

- Branch `main`, com commits pequenos e atômicos.
- Use **Conventional Commits** em PT-BR: `feat(pwa): adiciona bottom sheet de modelo`, `fix(relay): ...`, `docs: ...`, `test(protocol): ...`, `chore: ...`.
- Quando houver uma decisão relevante, o corpo do commit explica o **porquê**.
- Nunca reescreva histórico já enviado (`push --force`) nem faça commit de artefatos de build (`dist/`, `out/`, `*.vsix`).

---

## 10. Dicas de ambiente

- **SO de desenvolvimento:** Windows com PowerShell. Use caminhos com `path.join` e evite scripts que dependam de bash.
- **Transcripts do Antigravity:** ficam em `~/.gemini/antigravity/brain/<conversation-id>/`. Leia de forma incremental (tail) e tolere linhas parciais ou corrompidas.
- **Testar a extensão:** use `F5` (Extension Development Host). Para o relay local, use `wrangler dev`. Para o PWA, `vite dev`, apontando para o relay local.

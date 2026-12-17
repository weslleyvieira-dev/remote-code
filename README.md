# Remote Code *(nome provisório)*

Controle o **VS Code local e o agente Antigravity pelo celular**, com criptografia ponta a ponta (AES-GCM), PWA mobile-first (temas claro, escuro e sistema) e relay Cloudflare Workers + Durable Objects.

> **Status:** piloto funcional para **Antigravity**. Identidade visual definitiva pendente ([docs/branding.md](docs/branding.md)).

## Arquitetura

```mermaid
flowchart LR
  P["Celular (PWA)"] -- "WSS (AES-GCM)" --> R["Relay Cloudflare"]
  E["Extensão VS Code"] -- "WSS de saída (AES-GCM)" --> R
  E --> A["Antigravity"]
```

| Pacote | Descrição |
|---|---|
| `packages/protocol` | Tipos e schemas `zod` compartilhados + helpers AES-GCM |
| `packages/extension` | Extensão VS Code: conexão ao relay, `AntigravityAdapter`, comandos e terminal |
| `packages/pwa` | PWA React 19 + Vite + Tailwind v4 + Zustand + Workbox |
| `packages/relay` | Cloudflare Worker + Durable Objects (Hibernation API) |

## Scripts principais

```powershell
pnpm install       # instala dependências do workspace
pnpm lint          # ESLint + Prettier
pnpm typecheck     # verificação TypeScript strict em todos os pacotes
pnpm test          # suíte unitária/integração (Vitest)
pnpm build         # build de produção de todos os pacotes
pnpm test:e2e      # testes E2E mobile com Playwright
```

Para empacotar a extensão VS Code em `.vsix`:

```powershell
pnpm --filter remote-code-extension package
```

## Documentação

- [Guia de instalação e pareamento](docs/installation-and-pairing.md)
- [Plano de implementação](docs/implementation-plan.md)
- [Especificação do protocolo](docs/protocol.md)
- [Matriz de capacidades do Antigravity](docs/capabilities.md)
- [Identidade visual](docs/branding.md)
- [AGENTS.md](AGENTS.md)

## Referência

A arquitetura se inspira na extensão [Remote Agent Bridge](https://marketplace.visualstudio.com/items?itemName=navneet.remote-agent-bridge) (MIT).

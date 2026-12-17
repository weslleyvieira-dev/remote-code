# Remote Code *(nome provisório)*

Controle o **VS Code local e seus agentes de IA pelo celular**. O projeto é um PWA mobile-first (tema claro/escuro) conectado a uma extensão do VS Code por meio de um relay na Cloudflare.

> **Status:** 📐 planejamento. O piloto integra apenas o **Antigravity**.

## Componentes

| Pacote | Descrição |
|---|---|
| `packages/extension` | Extensão VS Code: conecta ao relay, integra o Antigravity e expõe comandos do VS Code |
| `packages/pwa` | Site/PWA em React + Vite, otimizado para celular |
| `packages/relay` | Cloudflare Worker + Durable Objects: pareamento, roteamento WebSocket (E2E) e hospedagem do PWA |
| `packages/protocol` | Tipos e schemas compartilhados das mensagens |

```mermaid
flowchart LR
  P["Celular (PWA)"] -- "WSS (E2E)" --> R["Relay Cloudflare"]
  E["Extensão VS Code"] -- "WSS de saída (E2E)" --> R
  E --> A["Antigravity"]
```

## Documentação

- [Plano de implementação](docs/implementation-plan.md)
- [Matriz de capacidades do Antigravity](docs/capabilities.md), a ser preenchida no spike (Fase 0)
- [Identidade visual](docs/branding.md): definições pendentes (nome, logo, paleta)
- [AGENTS.md](AGENTS.md): diretrizes para agentes de IA desenvolverem o projeto

## Referência

A arquitetura se inspira na extensão [Remote Agent Bridge](https://marketplace.visualstudio.com/items?itemName=navneet.remote-agent-bridge) (MIT).

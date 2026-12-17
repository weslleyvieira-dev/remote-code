# Matriz de capacidades: Antigravity

> A ser preenchida na **Fase 0 (Spike)** do [plano](./implementation-plan.md). Legenda: ✅ funciona · ⚠️ parcial/instável · ❌ indisponível · ⬜ não testado.

**Regra:** usar apenas os comandos expostos (`vscode.commands.getCommands()`) e os `exports` públicos da extensão `google.google-antigravity`. Não extrair credenciais de outros processos.

**Ambiente testado:** VS Code `x.y.z` · Antigravity `x.y.z` · SO `—`

| Operação | Mecanismo candidato | Status | Observações |
|---|---|---|---|
| Detectar extensão | `vscode.extensions.getExtension('google.google-antigravity')` | ⬜ | |
| Enviar prompt | `antigravity.sendPromptToAgentPanel` / `antigravity.agent.submitPrompt` | ⬜ | |
| Enviar prompt (fallback) | `antigravity.addContext` + `antigravity.triggerSend` | ⬜ | |
| Anexar imagem | `antigravity.addContext` | ⬜ | |
| Nova conversa | `antigravity.startNewConversation` / `antigravity.agent.newChat` | ⬜ | |
| Focar painel | `antigravity.panel.focus` / `antigravity.toggleChatFocus` | ⬜ | |
| Streaming da resposta | Watcher `~/.gemini/antigravity/brain/<id>/transcript.jsonl` | ⬜ | |
| Streaming (alternativa) | RPC `GetCascadeTrajectorySteps` (via exports) | ⬜ | |
| Listar sessões | Diretórios do `brain` / RPC `GetAllCascadeTrajectories` | ⬜ | |
| Carregar sessão | Transcript da sessão | ⬜ | |
| Aceitar/rejeitar passo | `antigravity.dynamic.acceptAgentStep` / `rejectAgentStep` | ⬜ | |
| Responder pergunta/permissão | RPC `HandleCascadeUserInteraction` (via exports) | ⬜ | |
| Parar execução | A investigar | ⬜ | |
| Listar/trocar modelo | A investigar | ⬜ | |
| Listar/trocar modo (Planning/Fast) | A investigar | ⬜ | |
| Workflows / skills / subagents | A investigar | ⬜ | |
| Uso de tokens / métricas | Dados da trajetória | ⬜ | |

## Comandos `antigravity.*` encontrados

```
(colar a saída do script de inspeção aqui)
```

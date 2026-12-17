# Matriz de capacidades: Antigravity

> A ser preenchida na **Fase 0 (Spike)** do [plano](./implementation-plan.md). Legenda: ✅ funciona · ⚠️ parcial/instável · ❌ indisponível · ⬜ não testado.

**Regra:** usar apenas os comandos expostos (`vscode.commands.getCommands()`) e os `exports` públicos da extensão `google.google-antigravity`. Não extrair credenciais de outros processos.

**Ambiente testado:** VS Code `1.151.0` · Antigravity `1.14.0` · SO `win32` (`x64`)

| Operação | Mecanismo candidato | Status | Observações |
|---|---|---|---|
| Detectar extensão | `vscode.extensions.getExtension('google.google-antigravity')` | ✅ | Ativa (`1.14.0`), `exports` públicos com `csrfToken` (`string(len=36)`) e `port` (`getter`) |
| Enviar prompt | `antigravity.sendPromptToAgentPanel` / `antigravity.agent.submitPrompt` | ❌ | Comandos não encontrados em `getCommands()` na v1.14.0 |
| Enviar prompt (fallback) | `antigravity.addContext` + `antigravity.triggerSend` | ⬜ | Ambos encontrados em `getCommands()`; falta validar execução |
| Anexar imagem | `antigravity.addContext` | ⬜ | Comando encontrado em `getCommands()`; falta validar assinatura/execução |
| Nova conversa | `antigravity.startNewConversation` | ⬜ | Comando encontrado (`antigravity.agent.newChat` não existe); falta validar execução |
| Focar painel | `antigravity.panel.focus` / `antigravity.toggleChatFocus` | ⬜ | Ambos encontrados em `getCommands()`; falta validar execução |
| Streaming da resposta | Watcher `~/.gemini/antigravity/brain/<id>/transcript.jsonl` | ⬜ | A validar no próximo item da Fase 0 |
| Streaming (alternativa) | RPC via `exports` (`port` + `csrfToken`) | ⬜ | `exports` confirmados; falta testar endpoints RPC |
| Listar sessões | Diretórios do `brain` / `antigravity.searchConversations` / RPC | ⬜ | A validar no próximo item da Fase 0 |
| Carregar sessão | `antigravity.openConversation` / transcript da sessão | ⬜ | `antigravity.openConversation` encontrado em `getCommands()`; falta validar |
| Aceitar/rejeitar passo | `antigravity.acceptAllChanges` / `rejectAllChanges` / `antigravity.prioritized.agent*` | ⬜ | `acceptAgentStep`/`rejectAgentStep` não existem na v1.14.0; há comandos de accept/reject em arquivo/hunk/all |
| Responder pergunta/permissão | RPC `HandleCascadeUserInteraction` (via `exports`) | ⬜ | `exports` (`port` + `csrfToken`) confirmados; falta validar RPC |
| Parar execução | `antigravity.dynamic.interruptAgent` | ⬜ | Comando encontrado ("Cancel / Stop Generation"); falta validar execução |
| Listar/trocar modelo | `antigravity.dynamic.toggleModelSelector` / RPC | ⬜ | Comando de UI encontrado; troca programática a investigar |
| Listar/trocar modo (Planning/Fast) | A investigar | ⬜ | Nenhum comando explícito de modo encontrado em `antigravity.*` |
| Workflows / skills / subagents | A investigar | ⬜ | Nenhum comando explícito encontrado em `antigravity.*` |
| Uso de tokens / métricas | Dados da trajetória | ⬜ | A investigar |

## `exports` públicos de `google.google-antigravity`

```json
{
  "csrfToken": "string(len=36)",
  "port": "[Accessor get=true set=false]"
}
```

## Comandos `antigravity.*` encontrados

```text
antigravity.acceptAllChanges
antigravity.addContext
antigravity.addFileToChat
antigravity.cancelComment
antigravity.commentForSelection
antigravity.createComment
antigravity.deleteComment
antigravity.downloadLogs
antigravity.dynamic.conversation.selectNext
antigravity.dynamic.conversation.selectPrevious
antigravity.dynamic.conversationView.findInConversation
antigravity.dynamic.interruptAgent
antigravity.dynamic.toggleModelSelector
antigravity.editComment
antigravity.explainAndFixProblem
antigravity.feedback
antigravity.inlineDiff.accept
antigravity.inlineDiff.acceptAll
antigravity.inlineDiff.acceptFocusedHunk
antigravity.inlineDiff.redo
antigravity.inlineDiff.reject
antigravity.inlineDiff.rejectAll
antigravity.inlineDiff.rejectFocusedHunk
antigravity.inlineDiff.undo
antigravity.insertSnippet
antigravity.insertTerminalOutput
antigravity.insertTerminalSnippet
antigravity.moveBetweenEditorAndSidebar
antigravity.openChangelog
antigravity.openConversation
antigravity.openSettings
antigravity.openTelemetrySettings
antigravity.panel.focus
antigravity.panel.open
antigravity.panel.removeView
antigravity.panel.resetViewLocation
antigravity.panel.toggleVisibility
antigravity.prioritized.agentAcceptAllInFile
antigravity.prioritized.agentAcceptFocusedHunk
antigravity.prioritized.agentFocusNextHunk
antigravity.prioritized.agentFocusPreviousHunk
antigravity.prioritized.agentRejectAllInFile
antigravity.prioritized.agentRejectFocusedHunk
antigravity.reconnect
antigravity.rejectAllChanges
antigravity.resetConversation
antigravity.resetConversationState
antigravity.saveComment
antigravity.searchConversations
antigravity.setServerUrl
antigravity.showThirdPartyNotices
antigravity.sideBySide.acceptAll
antigravity.sideBySide.rejectAll
antigravity.signIn
antigravity.signOut
antigravity.startNewConversation
antigravity.statusMenu
antigravity.toggleAgent.close
antigravity.toggleAgent.maximize
antigravity.toggleChatFocus
antigravity.toggleInlineDiff
antigravity.triggerSend
antigravity.triggerUpdate
```

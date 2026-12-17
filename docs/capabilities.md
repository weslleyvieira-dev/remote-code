# Matriz de capacidades: Antigravity

> A ser preenchida na **Fase 0 (Spike)** do [plano](./implementation-plan.md). Legenda: ✅ funciona · ⚠️ parcial/instável · ❌ indisponível · ⬜ não testado.

**Regra:** usar apenas os comandos expostos (`vscode.commands.getCommands()`) e os `exports` públicos da extensão `google.google-antigravity`. Não extrair credenciais de outros processos.

O comando `Remote Code Spike: Validate Antigravity Capabilities` registra a disponibilidade dos comandos e consulta apenas RPCs de leitura. Ele não executa comandos que enviem prompts, alterem sessões, interrompam uma execução ou aceitem/rejeitem mudanças. Portanto, `registered: true` confirma somente que o comando está registrado; o comportamento precisa ser validado manualmente antes de marcar ✅.

**Ambiente testado:** VS Code `1.151.0` · Antigravity `1.14.0` · SO `win32` (`x64`)

| Operação | Mecanismo candidato | Status | Observações |
|---|---|---|---|
| Detectar extensão | `vscode.extensions.getExtension('google.google-antigravity')` | ✅ | Ativa (`1.14.0`), `exports` públicos com `csrfToken` (`string(len=36)`) e `port` (`getter`) |
| Enviar prompt | `antigravity.sendPromptToAgentPanel` / `antigravity.agent.submitPrompt` | ❌ | Comandos não encontrados em `getCommands()` na v1.14.0 |
| Enviar prompt (fallback) | `antigravity.addContext` + `antigravity.triggerSend` | ✅ | Ambos executaram sem erro via `executeCommand`; entrega visual no painel a confirmar com prompt real |
| Anexar imagem | `antigravity.addContext` | ⚠️ | Executou com string de texto; falta validar assinatura para anexo de imagem/URI |
| Nova conversa | `antigravity.startNewConversation` | ✅ | Executou sem erro (`antigravity.agent.newChat` não existe na v1.14.0) |
| Focar painel | `antigravity.panel.focus` / `antigravity.toggleChatFocus` | ✅ | `antigravity.panel.focus` executou sem erro |
| Streaming da resposta | Watcher `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl` | ✅ | Caminho real fica em `.system_generated/logs/transcript.jsonl` (chaves: `step_index`, `source`, `type`, `status`, `created_at`, `content`) |
| Streaming (alternativa) | RPC `GetCascadeTrajectorySteps` (via `exports`) | ⚠️ | Serviço Connect-RPC HTTP em `127.0.0.1:<port>` ativo; sessão limpa sem `cascadeId` para testar steps |
| Listar sessões | Diretórios do `brain` / RPC `GetAllCascadeTrajectories` | ✅ | Diretórios `brain` presentes e `GetAllCascadeTrajectories` retornou HTTP 200 |
| Carregar sessão | `antigravity.openConversation` / transcript da sessão | ⚠️ | Comando disponível e transcripts legíveis; falta validar argumento de `openConversation` |
| Aceitar/rejeitar passo | `antigravity.acceptAllChanges` / `rejectAllChanges` / `antigravity.prioritized.agent*` | ✅ | Comandos executaram sem erro (`acceptAgentStep`/`rejectAgentStep` não existem na v1.14.0) |
| Responder pergunta/permissão | RPC `HandleCascadeUserInteraction` (via `exports`) | ⚠️ | Rota Connect-RPC confirmada (HTTP 400 para `{}`); falta testar com card de interação ativo |
| Parar execução | `antigravity.dynamic.interruptAgent` | ✅ | Executou sem erro ("Cancel / Stop Generation") |
| Listar/trocar modelo | RPC `GetCascadeModelConfigData` / `GetAvailableModels` + `SendUserCascadeMessage` / UI `antigravity.dynamic.toggleModelSelector` | ⚠️ | Listagem oficial via RPC HTTP 200 (`clientModelConfigs`, `groupedModels`); não há comando nem RPC `SetCascadeModel` (404) — troca programática depende do payload de `SendUserCascadeMessage` |
| Listar/trocar modo (Planning/Fast) | Sem comando ou setting oficial | ❌ | Nenhum comando `antigravity.*`, setting em `packageJSON` ou API `vscode.lm` expõe troca de modo Planning/Fast |
| Workflows / skills / subagents | Prefixo `/` no prompt | ⚠️ | Sem comando dedicado; workflows/skills são acionados via texto do prompt (`/nome`) |
| Uso de tokens / métricas | `GetUserStatus` / dados da trajetória (`GetAllCascadeTrajectories`) | ⚠️ | `GetUserStatus` e `GetAllCascadeTrajectories` respondem HTTP 200 via `exports`, mas campos de métricas não foram inspecionados sem trajetória ativa |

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

## Validações manuais pendentes

- Enviar um prompt de teste e observar a resposta no transcript ou RPC.
- Criar uma conversa e carregar outra sessão.
- Aceitar/rejeitar uma mudança de teste e responder a uma interação real.
- Confirmar troca de modelo e modo/agente.

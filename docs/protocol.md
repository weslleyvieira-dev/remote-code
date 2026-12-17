# Protocolo (`@remote-code/protocol`)

Todas as mensagens trafegadas entre a **Extensão VS Code** (`ide`) e o **PWA** (`client`) são validadas em runtime com **Zod** e carregam o campo obrigatório `v: 1`. O relay não lê nem interpreta o conteúdo dessas mensagens (payload cifrado ponta a ponta).

## Regras de versionamento

1. Toda mensagem possui `v: 1`, `type` (discriminador) e `id?: string` opcional para correlação.
2. Mudanças incompatíveis exigem incrementar `PROTOCOL_VERSION` e manter compatibilidade com a versão anterior durante o piloto.
3. Toda alteração de schema em `packages/protocol` exige atualização de testes e deste documento.

## Criptografia E2E e pareamento

- **Envelope cifrado (`EncryptedEnvelope`)**: `{ v: 1, alg: "A256GCM", iv, ct }`, onde `iv` (12 bytes aleatórios) e `ct` (ciphertext + tag GCM de 128 bits) são codificados em `base64url` sem padding.
- **Chave e pareamento**: a extensão gera um `token` de sala (≥ 256 bits) e uma chave simétrica `AES-GCM` de 256 bits. O link/QR tem o formato `<baseUrl>?token=<token>#k=<keyBase64Url>`, mantendo `#k=` apenas no fragmento para que nunca seja enviado ao servidor.

## Mensagens `Client -> IDE`

| `type` | Campos principais | Descrição |
|---|---|---|
| `SEND_PROMPT` | `text`, `images?`, `modeId?`, `modelId?`, `sessionId?` | Envia prompt com anexos de imagem opcionais |
| `STOP` | `sessionId?` | Interrompe a geração atual |
| `LIST_MODES` | — | Solicita lista de modos/agentes |
| `SET_MODE` | `modeId` | Seleciona modo/agente ativo |
| `LIST_MODELS` | — | Solicita lista de modelos disponíveis |
| `SET_MODEL` | `modelId` | Seleciona modelo ativo |
| `GET_SESSIONS` | — | Solicita lista de sessões |
| `LOAD_SESSION` | `sessionId` | Carrega uma sessão existente |
| `NEW_SESSION` | — | Inicia nova conversa |
| `RESET_TO_LIVE_SESSION` | — | Volta para a sessão ativa no VS Code |
| `INTERACTION_RESPONSE` | `interactionId`, `decision`, `optionId?`, `text?` | Responde aprovação/pergunta pendente |
| `LIST_COMMANDS` | `query?` | Lista comandos permitidos pela allowlist |
| `RUN_COMMAND` | `commandId`, `args?`, `confirmed?` | Executa comando do VS Code da allowlist |
| `TERMINAL_SEND` | `command`, `terminalId?` | Envia comando ao terminal integrado |
| `PING` | `ts?` | Heartbeat do cliente |

## Mensagens `IDE -> Client`

| `type` | Campos principais | Descrição |
|---|---|---|
| `INIT_STATE` | `workspace?`, `activeAgentId?`, `activeSessionId?`, `activeModeId?`, `activeModelId?`, `busy`, `agents`, `messages` | Snapshot inicial ao parear/reconectar |
| `STATE_UPDATE` | `activeAgentId?`, `activeSessionId?`, `activeModeId?`, `activeModelId?`, `busy?` | Atualização incremental de estado |
| `AGENTS_UPDATE` | `agents` | Lista atualizada de adapters/agentes |
| `CAPABILITIES` | `agentId`, `capabilities` | Capacidades reais detectadas no adapter |
| `CHAT_MESSAGE` | `message` | Nova mensagem ou atualização de streaming |
| `AGENT_PROGRESS` | `sessionId`, `status`, `detail?` | Estado atual da execução do agente |
| `PROMPT_RESULT` | `requestId?`, `ok`, `sessionId?`, `error?` | Resultado do envio de prompt |
| `MODES_PAYLOAD` | `modes`, `activeModeId?` | Lista de modos disponíveis |
| `MODELS_PAYLOAD` | `models`, `activeModelId?` | Lista de modelos disponíveis |
| `SESSIONS_PAYLOAD` | `sessions`, `activeSessionId?` | Lista de sessões disponíveis |
| `INTERACTION_REQUEST` | `interactionId`, `sessionId`, `kind`, `title`, `detail?`, `options?` | Solicitação de aprovação/permissão/pergunta |
| `INTERACTION_RESOLVED` | `interactionId`, `resolution` | Confirmação de resolução da interação |
| `COMMANDS_PAYLOAD` | `commands` | Comandos da allowlist disponíveis |
| `COMMAND_RESULT` | `commandId`, `ok`, `output?`, `error?` | Resultado da execução de comando |
| `TERMINAL_OUTPUT` | `terminalId`, `chunk`, `exitCode?` | Saída do terminal integrado |
| `WORKSPACE_INFO` | `workspace` | Metadados do workspace aberto |
| `PONG` | `ts?` | Resposta ao `PING` |
| `ERROR` | `code`, `message`, `recoverable?` | Erro estruturado propagado ao PWA |

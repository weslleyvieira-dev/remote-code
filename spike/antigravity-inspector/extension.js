const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const vscode = require("vscode");

/**
 * Safely describes a value's structure up to a bounded depth without invoking functions.
 * @param {unknown} value
 * @param {number} depth
 * @param {WeakSet<object>} seen
 * @returns {unknown}
 */
function describeShape(value, depth = 0, seen = new WeakSet()) {
  if (value === null) return null;
  const kind = typeof value;
  if (kind === "undefined") return "undefined";
  if (kind === "boolean" || kind === "number" || kind === "bigint" || kind === "symbol") {
    return kind;
  }
  if (kind === "string") {
    return `string(len=${value.length})`;
  }
  if (kind === "function") {
    const fn = /** @type {Function} */ (value);
    return `function ${fn.name || "anonymous"}(arity=${fn.length})`;
  }
  if (kind !== "object") {
    return kind;
  }

  const obj = /** @type {object} */ (value);
  if (seen.has(obj)) return "[Circular]";
  if (depth >= 3) {
    return Array.isArray(obj) ? `Array(len=${obj.length})` : `[Object ${obj.constructor?.name || "Object"}]`;
  }

  seen.add(obj);

  if (Array.isArray(obj)) {
    return {
      type: "Array",
      length: obj.length,
      sample: obj.slice(0, 5).map((item) => describeShape(item, depth + 1, seen)),
    };
  }

  /** @type {Record<string, unknown>} */
  const summary = {};
  for (const key of Object.getOwnPropertyNames(obj)) {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (descriptor && (descriptor.get || descriptor.set)) {
        summary[key] = `[Accessor get=${Boolean(descriptor.get)} set=${Boolean(descriptor.set)}]`;
      } else {
        summary[key] = describeShape(/** @type {Record<string, unknown>} */ (obj)[key], depth + 1, seen);
      }
    } catch (err) {
      summary[key] = `[Threw: ${err instanceof Error ? err.message : String(err)}]`;
    }
  }

  const proto = Object.getPrototypeOf(obj);
  if (proto && proto !== Object.prototype) {
    const protoMethods = [];
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (key === "constructor") continue;
      try {
        const descriptor = Object.getOwnPropertyDescriptor(proto, key);
        if (descriptor && typeof descriptor.value === "function") {
          protoMethods.push(`${key}(arity=${descriptor.value.length})`);
        } else if (descriptor && (descriptor.get || descriptor.set)) {
          protoMethods.push(`${key}[Accessor]`);
        }
      } catch {
        protoMethods.push(`${key}[Inaccessible]`);
      }
    }
    if (protoMethods.length > 0) {
      summary.__prototype__ = {
        name: proto.constructor?.name || "Prototype",
        members: protoMethods,
      };
    }
  }

  return summary;
}

/**
 * Inspects Antigravity commands and extension exports using official VS Code APIs only.
 * @param {vscode.OutputChannel} output
 */
async function runInspection(output) {
  output.clear();
  output.show(true);
  output.appendLine("[Remote Code Spike] Starting Antigravity inspection...");

  const allCommands = await vscode.commands.getCommands(true);
  const antigravityDotCommands = allCommands
    .filter((cmd) => cmd.startsWith("antigravity."))
    .sort();
  const otherAntigravityCommands = allCommands
    .filter((cmd) => !cmd.startsWith("antigravity.") && cmd.toLowerCase().includes("antigravity"))
    .sort();

  const matchingExtensions = vscode.extensions.all
    .filter((ext) => ext.id.toLowerCase().includes("antigravity"))
    .map((ext) => ({
      id: ext.id,
      isActive: ext.isActive,
      version: ext.packageJSON?.version ?? null,
      displayName: ext.packageJSON?.displayName ?? null,
    }));

  const targetExt = vscode.extensions.getExtension("google.google-antigravity");
  /** @type {Record<string, unknown>} */
  let targetReport = { found: false };

  if (targetExt) {
    let activationError = null;
    if (!targetExt.isActive) {
      try {
        await targetExt.activate();
      } catch (err) {
        activationError = err instanceof Error ? err.message : String(err);
      }
    }

    const contributedCommands = Array.isArray(targetExt.packageJSON?.contributes?.commands)
      ? targetExt.packageJSON.contributes.commands.map((c) => ({
          command: c.command,
          title: c.title,
        }))
      : [];

    targetReport = {
      found: true,
      id: targetExt.id,
      version: targetExt.packageJSON?.version ?? null,
      displayName: targetExt.packageJSON?.displayName ?? null,
      isActive: targetExt.isActive,
      activationError,
      contributedCommands,
      exportsShape: describeShape(targetExt.exports),
    };
  }

  const report = {
    timestamp: new Date().toISOString(),
    environment: {
      vscodeVersion: vscode.version,
      appName: vscode.env.appName,
      platform: process.platform,
      arch: process.arch,
    },
    antigravityDotCommands,
    otherAntigravityCommands,
    matchingExtensions,
    googleAntigravity: targetReport,
  };

  const jsonText = JSON.stringify(report, null, 2);
  output.appendLine(jsonText);

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (workspaceFolder) {
    const outPath = path.join(workspaceFolder.uri.fsPath, "docs", "spike-inspection.json");
    fs.writeFileSync(outPath, `${jsonText}\n`, "utf8");
    output.appendLine(`\n[Remote Code Spike] Report written to: ${outPath}`);
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(outPath));
    await vscode.window.showTextDocument(doc, { preview: false });
  } else {
    const doc = await vscode.workspace.openTextDocument({
      content: jsonText,
      language: "json",
    });
    await vscode.window.showTextDocument(doc, { preview: false });
  }
}

/**
 * Calls a local Antigravity Connect-RPC endpoint using official extension exports.
 * @param {number} port
 * @param {string} csrfToken
 * @param {string} method
 * @param {Record<string, unknown>} body
 * @returns {Promise<{ status: number; data: unknown; rawLength: number }>}
 */
function callLocalRpc(port, csrfToken, method, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: `/exa.language_server_pb.LanguageServerService/${method}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          "x-codeium-csrf-token": csrfToken,
          "Connect-Protocol-Version": "1",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed = null;
          try {
            parsed = text ? JSON.parse(text) : null;
          } catch {
            parsed = { nonJson: true, length: text.length };
          }
          resolve({
            status: res.statusCode ?? 0,
            data: parsed,
            rawLength: text.length,
          });
        });
      }
    );
    req.setTimeout(5000, () => {
      req.destroy(new Error("RPC request timeout"));
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

/**
 * Calls a read-only Connect-RPC method on localhost using the extension exports.
 * @param {number} port
 * @param {string} csrfToken
 * @param {string} method
 * @param {Record<string, unknown>} body
 */
async function probeRpc(port, csrfToken, method, body) {
  try {
    const res = await callLocalRpc(port, csrfToken, method, body);
    return {
      ok: res.status >= 200 && res.status < 300,
      protocol: "http",
      status: res.status,
      data: res.data,
      rawLength: res.rawLength,
    };
  } catch (err) {
    return {
      ok: false,
      protocol: "http",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Inspects local Antigravity brain transcript files without logging prompt/response text.
 */
function inspectBrainTranscripts() {
  const brainDir = path.join(os.homedir(), ".gemini", "antigravity", "brain");
  if (!fs.existsSync(brainDir)) {
    return { exists: false };
  }

  const entries = fs.readdirSync(brainDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  let directTranscripts = 0;
  let logsTranscripts = 0;
  /** @type {string[]} */
  let sampleKeys = [];

  for (const entry of entries) {
    const directPath = path.join(brainDir, entry.name, "transcript.jsonl");
    const logsPath = path.join(brainDir, entry.name, ".system_generated", "logs", "transcript.jsonl");
    if (fs.existsSync(directPath)) directTranscripts += 1;
    if (fs.existsSync(logsPath)) {
      logsTranscripts += 1;
      if (sampleKeys.length === 0) {
        try {
          const firstLine = fs.readFileSync(logsPath, "utf8").split(/\r?\n/).find((l) => l.trim().length > 0);
          if (firstLine) {
            const parsed = JSON.parse(firstLine);
            if (parsed && typeof parsed === "object") {
              sampleKeys = Object.keys(parsed);
            }
          }
        } catch {
          // ignore malformed line in spike probe
        }
      }
    }
  }

  return {
    exists: true,
    sessionDirsCount: entries.length,
    directTranscripts,
    logsTranscripts,
    sampleLineKeys: sampleKeys,
  };
}

/**
 * Validates Antigravity Fase 0 item 2 capabilities using only official APIs/exports.
 * @param {vscode.OutputChannel} output
 */
async function runValidation(output) {
  output.clear();
  output.show(true);
  output.appendLine("[Remote Code Spike] Starting Fase 0 item 2 validation...");

  const targetExt = vscode.extensions.getExtension("google.google-antigravity");
  if (!targetExt) {
    output.appendLine("[Remote Code Spike] google.google-antigravity not found.");
    return;
  }
  if (!targetExt.isActive) {
    await targetExt.activate();
  }

  const exportsObj = /** @type {{ port?: number; csrfToken?: string } | undefined} */ (targetExt.exports);
  const port = exportsObj?.port;
  const csrfToken = exportsObj?.csrfToken;

  /** @type {Record<string, unknown>} */
  const rpcReport = {
    hasPort: typeof port === "number",
    hasCsrfToken: typeof csrfToken === "string" && csrfToken.length > 0,
    HandleCascadeUserInteraction: {
      tested: false,
      reason: "Requires an active user interaction; an empty request could affect the session.",
    },
  };

  if (typeof port === "number" && typeof csrfToken === "string") {
    const trajectoriesRes = await probeRpc(port, csrfToken, "GetAllCascadeTrajectories", {});
    let firstCascadeId = null;
    let trajectoryCount = null;
    let trajectoryKeys = [];

    if (trajectoriesRes.ok && trajectoriesRes.data && typeof trajectoriesRes.data === "object") {
      const data = /** @type {Record<string, unknown>} */ (trajectoriesRes.data);
      trajectoryKeys = Object.keys(data);
      const summaries = data.trajectorySummaries;
      if (summaries && typeof summaries === "object" && !Array.isArray(summaries)) {
        const ids = Object.keys(summaries);
        trajectoryCount = ids.length;
        firstCascadeId = ids[0] ?? null;
      }
    }

    rpcReport.GetAllCascadeTrajectories = {
      ok: trajectoriesRes.ok,
      protocol: trajectoriesRes.protocol,
      status: trajectoriesRes.status ?? null,
      error: trajectoriesRes.error ?? null,
      topKeys: trajectoryKeys,
      trajectoryCount,
      hasSampleCascadeId: Boolean(firstCascadeId),
    };

    if (firstCascadeId) {
      const stepsRes = await probeRpc(port, csrfToken, "GetCascadeTrajectorySteps", {
        cascadeId: firstCascadeId,
      });
      let stepsCount = null;
      let stepTopKeys = [];
      let sampleStepTypes = [];
      if (stepsRes.ok && stepsRes.data && typeof stepsRes.data === "object") {
        const data = /** @type {Record<string, unknown>} */ (stepsRes.data);
        stepTopKeys = Object.keys(data);
        if (Array.isArray(data.steps)) {
          stepsCount = data.steps.length;
          sampleStepTypes = Array.from(
            new Set(
              data.steps
                .slice(0, 20)
                .map((s) => (s && typeof s === "object" ? /** @type {Record<string, unknown>} */ (s).type : null))
                .filter((t) => typeof t === "string")
            )
          );
        }
      }
      rpcReport.GetCascadeTrajectorySteps = {
        ok: stepsRes.ok,
        protocol: stepsRes.protocol,
        status: stepsRes.status ?? null,
        error: stepsRes.error ?? null,
        topKeys: stepTopKeys,
        stepsCount,
        sampleStepTypes,
      };
    }

  }

  const registeredCommands = new Set(await vscode.commands.getCommands(true));
  const commandCandidates = [
    "antigravity.sendPromptToAgentPanel",
    "antigravity.agent.submitPrompt",
    "antigravity.panel.focus",
    "antigravity.toggleChatFocus",
    "antigravity.startNewConversation",
    "antigravity.addContext",
    "antigravity.triggerSend",
    "antigravity.dynamic.interruptAgent",
    "antigravity.acceptAllChanges",
    "antigravity.rejectAllChanges",
    "antigravity.inlineDiff.accept",
    "antigravity.inlineDiff.reject",
    "antigravity.prioritized.agentAcceptAllInFile",
    "antigravity.prioritized.agentRejectAllInFile",
    "antigravity.openConversation",
    "antigravity.searchConversations",
    "antigravity.dynamic.toggleModelSelector",
  ];
  const commandResults = commandCandidates.map((command) => ({
    command,
    registered: registeredCommands.has(command),
    executed: false,
  }));

  const report = {
    timestamp: new Date().toISOString(),
    environment: {
      vscodeVersion: vscode.version,
      antigravityVersion: targetExt.packageJSON?.version ?? null,
      platform: process.platform,
    },
    transcripts: inspectBrainTranscripts(),
    rpc: rpcReport,
    commands: commandResults,
    manualValidationRequired: [
      "Send a prompt and observe the response stream.",
      "Create and load a conversation.",
      "Accept or reject a proposed change.",
      "Respond to a real user interaction request.",
      "Change the model and agent mode.",
    ],
  };

  const jsonText = JSON.stringify(report, null, 2);
  output.appendLine(jsonText);

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (workspaceFolder) {
    const outPath = path.join(workspaceFolder.uri.fsPath, "docs", "spike-validation.json");
    fs.writeFileSync(outPath, `${jsonText}\n`, "utf8");
    output.appendLine(`\n[Remote Code Spike] Validation report written to: ${outPath}`);
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(outPath));
    await vscode.window.showTextDocument(doc, { preview: false });
  } else {
    const doc = await vscode.workspace.openTextDocument({
      content: jsonText,
      language: "json",
    });
    await vscode.window.showTextDocument(doc, { preview: false });
  }
}

/**
 * Investigates official ways to list/switch model and mode/agent in Antigravity.
 * @param {vscode.OutputChannel} output
 */
async function runModelModeInvestigation(output) {
  output.clear();
  output.show(true);
  output.appendLine("[Remote Code Spike] Investigating model and mode/agent options...");

  const targetExt = vscode.extensions.getExtension("google.google-antigravity");
  if (!targetExt) {
    output.appendLine("[Remote Code Spike] google.google-antigravity not found.");
    return;
  }
  if (!targetExt.isActive) {
    await targetExt.activate();
  }

  const configContrib = targetExt.packageJSON?.contributes?.configuration;
  const configSections = Array.isArray(configContrib) ? configContrib : configContrib ? [configContrib] : [];
  const contributedSettings = configSections.map((section) => {
    const props = section?.properties && typeof section.properties === "object" ? section.properties : {};
    /** @type {Record<string, unknown>} */
    const summarizedProps = {};
    for (const [key, schema] of Object.entries(props)) {
      if (schema && typeof schema === "object") {
        const s = /** @type {Record<string, unknown>} */ (schema);
        summarizedProps[key] = {
          type: s.type ?? null,
          enum: Array.isArray(s.enum) ? s.enum : null,
          default: s.default ?? null,
        };
      }
    }
    return {
      title: section?.title ?? null,
      properties: summarizedProps,
    };
  });

  let lmModels = [];
  let lmError = null;
  try {
    if (vscode.lm && typeof vscode.lm.selectChatModels === "function") {
      const models = await vscode.lm.selectChatModels();
      lmModels = models.map((m) => ({
        id: m.id,
        vendor: m.vendor,
        family: m.family,
        name: m.name,
      }));
    }
  } catch (err) {
    lmError = err instanceof Error ? err.message : String(err);
  }

  const exportsObj = /** @type {{ port?: number; csrfToken?: string } | undefined} */ (targetExt.exports);
  const port = exportsObj?.port;
  const csrfToken = exportsObj?.csrfToken;

  const candidateRpcMethods = [
    "GetUserStatus",
    "GetCascadeModelConfigData",
    "GetModelConfigs",
    "GetAvailableModels",
    "SetCascadeModel",
    "UpdateCascadeConfig",
    "SendUserCascadeMessage",
    "StartCascade",
  ];

  /** @type {Record<string, unknown>} */
  const rpcProbes = {};
  if (typeof port === "number" && typeof csrfToken === "string") {
    for (const method of candidateRpcMethods) {
      const res = await probeRpc(port, csrfToken, method, {});
      rpcProbes[method] = {
        ok: res.ok,
        status: res.status ?? null,
        topKeys:
          res.ok && res.status === 200 && res.data && typeof res.data === "object"
            ? Object.keys(/** @type {Record<string, unknown>} */ (res.data))
            : [],
      };
    }
  }

  const report = {
    timestamp: new Date().toISOString(),
    environment: {
      vscodeVersion: vscode.version,
      antigravityVersion: targetExt.packageJSON?.version ?? null,
    },
    contributedSettings,
    vscodeLm: {
      available: Boolean(vscode.lm && typeof vscode.lm.selectChatModels === "function"),
      modelsCount: lmModels.length,
      models: lmModels,
      error: lmError,
    },
    rpcProbes,
  };

  const jsonText = JSON.stringify(report, null, 2);
  output.appendLine(jsonText);

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (workspaceFolder) {
    const outPath = path.join(workspaceFolder.uri.fsPath, "docs", "spike-model-mode.json");
    fs.writeFileSync(outPath, `${jsonText}\n`, "utf8");
    output.appendLine(`\n[Remote Code Spike] Model/mode report written to: ${outPath}`);
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(outPath));
    await vscode.window.showTextDocument(doc, { preview: false });
  } else {
    const doc = await vscode.workspace.openTextDocument({
      content: jsonText,
      language: "json",
    });
    await vscode.window.showTextDocument(doc, { preview: false });
  }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  const output = vscode.window.createOutputChannel("Remote Code Spike");
  context.subscriptions.push(output);

  context.subscriptions.push(
    vscode.commands.registerCommand("remoteCodeSpike.inspectAntigravity", () => {
      void runInspection(output);
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand("remoteCodeSpike.validateAntigravity", () => {
      void runValidation(output).catch((err) => {
        output.appendLine(`[Remote Code Spike] Validation failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand("remoteCodeSpike.investigateModelAndMode", () => {
      void runModelModeInvestigation(output).catch((err) => {
        output.appendLine(`[Remote Code Spike] Investigation failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    })
  );

  void runInspection(output);
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
};

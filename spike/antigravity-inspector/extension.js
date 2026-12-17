const fs = require("fs");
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
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  const output = vscode.window.createOutputChannel("Remote Code Spike");
  context.subscriptions.push(output);

  const disposable = vscode.commands.registerCommand("remoteCodeSpike.inspectAntigravity", () => {
    void runInspection(output);
  });
  context.subscriptions.push(disposable);

  void runInspection(output);
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
};

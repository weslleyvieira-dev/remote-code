import { describe, expect, it } from "vitest";
import {
  buildPairingUrl,
  encryptPayload,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
} from "@remote-code/protocol";
import { decryptIdeMessage, encryptClientMessage, parsePwaPairingUrl } from "./e2e.js";

describe("PWA E2E client", () => {
  it("parses #k= pairing URL and encrypts/decrypts messages", async () => {
    const token = generatePairingToken();
    const key = await generateE2EKey();
    const keyBase64Url = await exportE2EKey(key);
    const url = buildPairingUrl({
      baseUrl: "https://relay.example/",
      token,
      keyBase64Url,
    });

    const creds = await parsePwaPairingUrl(url);
    expect(creds.token).toBe(token);

    const clientEnvelope = await encryptClientMessage(creds.key, {
      v: 1,
      type: "PING",
      id: "p1",
      ts: 100,
    });
    expect(clientEnvelope).not.toContain("PING");

    const ideEnvelope = await encryptPayload(
      key,
      JSON.stringify({ v: 1, type: "PONG", id: "p1", ts: 101 })
    );
    const decrypted = await decryptIdeMessage(creds.key, ideEnvelope);
    expect(decrypted).toEqual({ v: 1, type: "PONG", id: "p1", ts: 101 });
  });
});

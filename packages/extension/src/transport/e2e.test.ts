import { describe, expect, it } from "vitest";
import { encryptPayload, parsePairingUrl } from "@remote-code/protocol";
import { createPairingSession, decryptClientMessage, encryptIdeMessage } from "./e2e.js";

describe("Extension E2E transport", () => {
  it("generates pairing session and encrypts/decrypts messages", async () => {
    const session = await createPairingSession("https://relay.example/");
    const parsed = parsePairingUrl(session.pairingUrl);
    expect(parsed.token).toBe(session.token);
    expect(parsed.keyBase64Url).toBe(session.keyBase64Url);

    const ideMsg = {
      v: 1 as const,
      type: "PONG" as const,
      id: "ping-1",
      ts: 1234,
    };
    const encrypted = await encryptIdeMessage(session.key, ideMsg);
    expect(encrypted).not.toContain("PONG");

    const clientPlain = JSON.stringify({
      v: 1,
      type: "PING",
      id: "ping-2",
      ts: 5678,
    });
    const clientEnvelope = await encryptPayload(session.key, clientPlain);
    const decrypted = await decryptClientMessage(session.key, clientEnvelope);
    expect(decrypted).toEqual({
      v: 1,
      type: "PING",
      id: "ping-2",
      ts: 5678,
    });
  });
});

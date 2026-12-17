import { describe, expect, it } from "vitest";
import {
  buildPairingUrl,
  decryptPayload,
  encryptPayload,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
  importE2EKey,
  parsePairingUrl,
} from "./crypto.js";

describe("E2E AES-GCM crypto", () => {
  it("encrypts and decrypts payloads round-trip", async () => {
    const key = await generateE2EKey();
    const exported = await exportE2EKey(key);
    const imported = await importE2EKey(exported);

    const plaintext = JSON.stringify({
      v: 1,
      type: "PROMPT",
      text: "Olá Antigravity! 🚀",
    });

    const envelope = await encryptPayload(key, plaintext);
    expect(envelope).not.toContain("Antigravity");

    const decrypted = await decryptPayload(imported, envelope);
    expect(decrypted).toBe(plaintext);
  });

  it("fails decryption with wrong key or tampered ciphertext", async () => {
    const keyA = await generateE2EKey();
    const keyB = await generateE2EKey();

    const envelope = await encryptPayload(keyA, "secret payload");
    await expect(decryptPayload(keyB, envelope)).rejects.toThrow();

    const parsed = JSON.parse(envelope) as { v: number; alg: string; iv: string; ct: string };
    const tampered = JSON.stringify({
      ...parsed,
      ct: parsed.ct.slice(0, -2) + (parsed.ct.endsWith("AA") ? "BB" : "AA"),
    });
    await expect(decryptPayload(keyA, tampered)).rejects.toThrow();
  });

  it("builds and parses pairing URL with key strictly in #k= fragment", async () => {
    const token = generatePairingToken();
    const key = await generateE2EKey();
    const keyBase64Url = await exportE2EKey(key);

    const url = buildPairingUrl({
      baseUrl: "https://relay.example/",
      token,
      keyBase64Url,
    });

    const parsedUrl = new URL(url);
    expect(parsedUrl.searchParams.get("token")).toBe(token);
    expect(parsedUrl.searchParams.get("k")).toBeNull();
    expect(parsedUrl.hash).toBe(`#k=${keyBase64Url}`);

    const extracted = parsePairingUrl(url);
    expect(extracted).toEqual({ token, keyBase64Url });

    expect(() => parsePairingUrl(`https://relay.example/?token=${token}`)).toThrow();
  });
});

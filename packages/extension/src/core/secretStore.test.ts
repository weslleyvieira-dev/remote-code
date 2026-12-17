import { describe, expect, it } from "vitest";
import { parsePairingUrl } from "@remote-code/protocol";
import { PairingSecretStore, type SecretStorageLike } from "./secretStore.js";

class InMemorySecretStorage implements SecretStorageLike {
  readonly map = new Map<string, string>();

  get(key: string): Promise<string | undefined> {
    return Promise.resolve(this.map.get(key));
  }

  store(key: string, value: string): Promise<void> {
    this.map.set(key, value);
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    this.map.delete(key);
    return Promise.resolve();
  }
}

describe("PairingSecretStore", () => {
  it("creates, persists, reuses, and rotates pairing credentials", async () => {
    const secrets = new InMemorySecretStorage();
    const store = new PairingSecretStore(secrets);

    const first = await store.getOrCreateSession("https://relay.example/");
    expect(secrets.map.size).toBe(1);
    expect(parsePairingUrl(first.pairingUrl)).toEqual({
      token: first.token,
      keyBase64Url: first.keyBase64Url,
    });

    // Reuses persisted credentials
    const second = await store.getOrCreateSession("https://relay.example/");
    expect(second.token).toBe(first.token);
    expect(second.keyBase64Url).toBe(first.keyBase64Url);

    // Regenerate rotates token and key
    const rotated = await store.regenerateSession("https://relay.example/");
    expect(rotated.token).not.toBe(first.token);
    expect(rotated.keyBase64Url).not.toBe(first.keyBase64Url);

    // Corrupted secret is safely replaced
    secrets.map.set("remoteCode.pairingCredentials", "{invalid-json");
    const recovered = await store.getOrCreateSession("https://relay.example/");
    expect(recovered.token).not.toBe(rotated.token);

    await store.clear();
    expect(secrets.map.size).toBe(0);
  });
});

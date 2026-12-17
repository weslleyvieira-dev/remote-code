import { buildPairingUrl, importE2EKey, pairingDataSchema } from "@remote-code/protocol";
import { createPairingSession, type PairingSession } from "../transport/e2e.js";

const PAIRING_STORAGE_KEY = "remoteCode.pairingCredentials";

export interface SecretStorageLike {
  get(key: string): Thenable<string | undefined>;
  store(key: string, value: string): Thenable<void>;
  delete(key: string): Thenable<void>;
}

/**
 * Persists room token and E2E AES-GCM key in VS Code SecretStorage,
 * validating stored payloads with Zod before use.
 */
export class PairingSecretStore {
  constructor(private readonly secrets: SecretStorageLike) {}

  async getOrCreateSession(baseUrl: string): Promise<PairingSession> {
    const raw = await this.secrets.get(PAIRING_STORAGE_KEY);
    if (raw) {
      try {
        const parsedJson: unknown = JSON.parse(raw);
        const creds = pairingDataSchema.parse(parsedJson);
        const key = await importE2EKey(creds.keyBase64Url, true);
        const pairingUrl = buildPairingUrl({
          baseUrl,
          token: creds.token,
          keyBase64Url: creds.keyBase64Url,
        });
        return {
          token: creds.token,
          key,
          keyBase64Url: creds.keyBase64Url,
          pairingUrl,
        };
      } catch {
        // Corrupted or invalid secret; regenerate cleanly.
      }
    }

    return this.regenerateSession(baseUrl);
  }

  async regenerateSession(baseUrl: string): Promise<PairingSession> {
    const session = await createPairingSession(baseUrl);
    await this.secrets.store(
      PAIRING_STORAGE_KEY,
      JSON.stringify({
        token: session.token,
        keyBase64Url: session.keyBase64Url,
      })
    );
    return session;
  }

  async clear(): Promise<void> {
    await this.secrets.delete(PAIRING_STORAGE_KEY);
  }
}

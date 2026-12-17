import {
  decryptPayload,
  encryptPayload,
  importE2EKey,
  parseIdeMessage,
  parsePairingUrl,
  type ClientToIdeMessage,
  type IdeToClientMessage,
} from "@remote-code/protocol";

export interface PwaPairingCredentials {
  token: string;
  key: CryptoKey;
}

/**
 * Extracts the room token and `#k=` AES-GCM key from a pairing URL
 * and imports the key as non-extractable for client-side E2E messaging.
 */
export async function parsePwaPairingUrl(rawUrl: string): Promise<PwaPairingCredentials> {
  const { token, keyBase64Url } = parsePairingUrl(rawUrl);
  const key = await importE2EKey(keyBase64Url, false);
  return { token, key };
}

export async function encryptClientMessage(
  key: CryptoKey,
  message: ClientToIdeMessage
): Promise<string> {
  return encryptPayload(key, JSON.stringify(message));
}

export async function decryptIdeMessage(
  key: CryptoKey,
  rawEnvelope: string
): Promise<IdeToClientMessage> {
  const plaintext = await decryptPayload(key, rawEnvelope);
  const parsed: unknown = JSON.parse(plaintext);
  const result = parseIdeMessage(parsed);
  if (!result.success) {
    throw result.error;
  }
  return result.data;
}

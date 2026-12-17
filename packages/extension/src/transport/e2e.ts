import {
  buildPairingUrl,
  decryptPayload,
  encryptPayload,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
  parseClientMessage,
  type ClientToIdeMessage,
  type IdeToClientMessage,
} from "@remote-code/protocol";

export interface PairingSession {
  token: string;
  key: CryptoKey;
  keyBase64Url: string;
  pairingUrl: string;
}

/**
 * Generates a fresh 256-bit room token, a 256-bit AES-GCM key, and a pairing URL
 * whose key lives strictly in the `#k=` fragment so it never reaches the server.
 */
export async function createPairingSession(baseUrl: string): Promise<PairingSession> {
  const token = generatePairingToken();
  const key = await generateE2EKey();
  const keyBase64Url = await exportE2EKey(key);
  const pairingUrl = buildPairingUrl({ baseUrl, token, keyBase64Url });

  return { token, key, keyBase64Url, pairingUrl };
}

export async function encryptIdeMessage(
  key: CryptoKey,
  message: IdeToClientMessage
): Promise<string> {
  return encryptPayload(key, JSON.stringify(message));
}

export async function decryptClientMessage(
  key: CryptoKey,
  rawEnvelope: string
): Promise<ClientToIdeMessage> {
  const plaintext = await decryptPayload(key, rawEnvelope);
  const parsed: unknown = JSON.parse(plaintext);
  const result = parseClientMessage(parsed);
  if (!result.success) {
    throw result.error;
  }
  return result.data;
}

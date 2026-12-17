import { z } from "zod";

export const AES_GCM_IV_BYTES = 12;
export const AES_GCM_KEY_BYTES = 32;
export const PAIRING_TOKEN_BYTES = 32;

const BASE64URL_256_BIT_REGEX = /^[A-Za-z0-9_-]{43}$/;

export const encryptedEnvelopeSchema = z.object({
  v: z.literal(1),
  alg: z.literal("A256GCM"),
  iv: z.string().min(1),
  ct: z.string().min(1),
});

export type EncryptedEnvelope = z.infer<typeof encryptedEnvelopeSchema>;

export const pairingDataSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/, "Invalid pairing token"),
  keyBase64Url: z.string().regex(BASE64URL_256_BIT_REGEX, "Invalid E2E key"),
});

export type PairingData = z.infer<typeof pairingDataSchema>;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + "=".repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function generatePairingToken(): string {
  const bytes = new Uint8Array(PAIRING_TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function generateE2EKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: AES_GCM_KEY_BYTES * 8 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export async function exportE2EKey(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", key);
  return toBase64Url(new Uint8Array(raw));
}

export async function importE2EKey(keyBase64Url: string, extractable = false): Promise<CryptoKey> {
  if (!BASE64URL_256_BIT_REGEX.test(keyBase64Url)) {
    throw new Error("Invalid AES-GCM key format");
  }
  const rawBytes = fromBase64Url(keyBase64Url);
  if (rawBytes.byteLength !== AES_GCM_KEY_BYTES) {
    throw new Error("Invalid AES-GCM key length");
  }
  return crypto.subtle.importKey("raw", toArrayBuffer(rawBytes), { name: "AES-GCM" }, extractable, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptPayload(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = new Uint8Array(AES_GCM_IV_BYTES);
  crypto.getRandomValues(iv);

  const encoded = textEncoder.encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );

  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: "A256GCM",
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ciphertext)),
  };

  return JSON.stringify(envelope);
}

export async function decryptPayload(key: CryptoKey, rawEnvelope: string): Promise<string> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawEnvelope);
  } catch {
    throw new Error("Invalid encrypted envelope JSON");
  }

  const envelope = encryptedEnvelopeSchema.parse(parsedJson);
  const iv = fromBase64Url(envelope.iv);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error("Invalid AES-GCM IV length");
  }

  const ciphertext = fromBase64Url(envelope.ct);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext)
  );

  return textDecoder.decode(new Uint8Array(decrypted));
}

export function buildPairingUrl(params: {
  baseUrl: string;
  token: string;
  keyBase64Url: string;
}): string {
  const validated = pairingDataSchema.parse({
    token: params.token,
    keyBase64Url: params.keyBase64Url,
  });
  const url = new URL(params.baseUrl);
  url.searchParams.set("token", validated.token);
  url.hash = `k=${validated.keyBase64Url}`;
  return url.toString();
}

export function parsePairingUrl(rawUrl: string): PairingData {
  const url = new URL(rawUrl);
  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(hash);

  return pairingDataSchema.parse({
    token: url.searchParams.get("token"),
    keyBase64Url: hashParams.get("k"),
  });
}

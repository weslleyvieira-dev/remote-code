import { pairingDataSchema, parsePairingUrl } from "@remote-code/protocol";
import { z } from "zod";

export const DEVICE_PAIRING_STORAGE_KEY = "remote-code:device-pairing";

export const storedPairingSchema = pairingDataSchema.extend({
  relayBaseUrl: z.url(),
});

export type StoredPairing = z.infer<typeof storedPairingSchema>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof globalThis.localStorage !== "undefined") {
    return globalThis.localStorage;
  }
  return null;
}

export function loadStoredPairing(
  storage: StorageLike | null = getDefaultStorage()
): StoredPairing | null {
  if (!storage) {
    return null;
  }
  const raw = storage.getItem(DEVICE_PAIRING_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsedJson: unknown = JSON.parse(raw);
    return storedPairingSchema.parse(parsedJson);
  } catch {
    storage.removeItem(DEVICE_PAIRING_STORAGE_KEY);
    return null;
  }
}

export function saveStoredPairing(
  pairing: StoredPairing,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) {
    return;
  }
  const validated = storedPairingSchema.parse(pairing);
  storage.setItem(DEVICE_PAIRING_STORAGE_KEY, JSON.stringify(validated));
}

export function clearStoredPairing(storage: StorageLike | null = getDefaultStorage()): void {
  storage?.removeItem(DEVICE_PAIRING_STORAGE_KEY);
}

export function parseAndStorePairingUrl(
  rawUrl: string,
  storage: StorageLike | null = getDefaultStorage()
): StoredPairing {
  const { token, keyBase64Url } = parsePairingUrl(rawUrl);
  const url = new URL(rawUrl);
  const stored: StoredPairing = {
    token,
    keyBase64Url,
    relayBaseUrl: url.origin,
  };
  saveStoredPairing(stored, storage);
  return stored;
}

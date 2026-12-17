import {
  buildPairingUrl,
  exportE2EKey,
  generateE2EKey,
  generatePairingToken,
} from "@remote-code/protocol";
import { describe, expect, it } from "vitest";
import {
  clearStoredPairing,
  DEVICE_PAIRING_STORAGE_KEY,
  loadStoredPairing,
  parseAndStorePairingUrl,
  type StorageLike,
} from "./pairingStorage.js";

function createMemoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("pairingStorage", () => {
  it("parses pairing URL, persists credentials, and clears corrupted entries", async () => {
    const storage = createMemoryStorage();
    const token = generatePairingToken();
    const keyBase64Url = await exportE2EKey(await generateE2EKey());
    const url = buildPairingUrl({
      baseUrl: "https://relay.example/",
      token,
      keyBase64Url,
    });

    const stored = parseAndStorePairingUrl(url, storage);
    expect(stored).toEqual({
      token,
      keyBase64Url,
      relayBaseUrl: "https://relay.example",
    });

    expect(loadStoredPairing(storage)).toEqual(stored);

    // Corrupted JSON is discarded cleanly
    storage.map.set(DEVICE_PAIRING_STORAGE_KEY, "{bad-json");
    expect(loadStoredPairing(storage)).toBeNull();
    expect(storage.map.has(DEVICE_PAIRING_STORAGE_KEY)).toBe(false);

    parseAndStorePairingUrl(url, storage);
    clearStoredPairing(storage);
    expect(loadStoredPairing(storage)).toBeNull();
  });
});

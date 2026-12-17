import { describe, expect, it } from "vitest";
import { EXTENSION_BRAND } from "./brand.js";

describe("extension brand placeholder", () => {
  it("centralizes placeholder brand constants", () => {
    expect(EXTENSION_BRAND.isPlaceholder).toBe(true);
    expect(EXTENSION_BRAND.name).toBe("Remote Code");
  });
});

import { describe, expect, it } from "vitest";
import {
  arrayBufferToBase64,
  fileToAttachmentImage,
  isSupportedImageMimeType,
  MAX_IMAGE_BYTES,
} from "./imageAttachment.js";

describe("imageAttachment", () => {
  it("validates supported image MIME types", () => {
    expect(isSupportedImageMimeType("image/png")).toBe(true);
    expect(isSupportedImageMimeType("image/jpeg")).toBe(true);
    expect(isSupportedImageMimeType("image/webp")).toBe(true);
    expect(isSupportedImageMimeType("image/gif")).toBe(true);
    expect(isSupportedImageMimeType("image/svg+xml")).toBe(false);
    expect(isSupportedImageMimeType("application/pdf")).toBe(false);
  });

  it("encodes ArrayBuffer to base64", () => {
    const bytes = new Uint8Array([72, 101, 108, 108, 111]);
    expect(arrayBufferToBase64(bytes.buffer)).toBe("SGVsbG8=");
  });

  it("converts valid File to AttachmentImage and rejects invalid files", async () => {
    const validFile = new File([new Uint8Array([1, 2, 3])], "foto.png", {
      type: "image/png",
    });
    const attachment = await fileToAttachmentImage(validFile);
    expect(attachment.mimeType).toBe("image/png");
    expect(attachment.name).toBe("foto.png");
    expect(attachment.dataBase64).toBe("AQID");

    const invalidType = new File(["<svg/>"], "icon.svg", {
      type: "image/svg+xml",
    });
    await expect(fileToAttachmentImage(invalidType)).rejects.toThrow(/Formato não suportado/);

    const oversized = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "grande.png", {
      type: "image/png",
    });
    await expect(fileToAttachmentImage(oversized)).rejects.toThrow(/excede o limite/);
  });
});

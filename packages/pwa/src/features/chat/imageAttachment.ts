import type { AttachmentImage } from "@remote-code/protocol";

export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export type SupportedImageMimeType = (typeof SUPPORTED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB
export const MAX_IMAGES_PER_PROMPT = 4;

export function isSupportedImageMimeType(mimeType: string): mimeType is SupportedImageMimeType {
  return (SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function fileToAttachmentImage(file: File): Promise<AttachmentImage> {
  if (!isSupportedImageMimeType(file.type)) {
    throw new Error(
      `Formato não suportado (${file.type || "desconhecido"}). Use PNG, JPEG, WEBP ou GIF.`
    );
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`A imagem "${file.name}" excede o limite de 5 MB.`);
  }

  const buffer = await file.arrayBuffer();
  return {
    id: `img-${crypto.randomUUID()}`,
    mimeType: file.type,
    dataBase64: arrayBufferToBase64(buffer),
    name: file.name || undefined,
  };
}

"use client";
import { IMAGE_MAX_CHARS } from "./draw";

/** Crops to a square, scales down and encodes as a small data URL that fits in the draw document. */
export async function fileToThumb(file: File, { square = true } = {}): Promise<string> {
  const bitmap = await createImageBitmap(file);
  for (const [size, quality] of [[192, 0.82], [160, 0.7], [128, 0.6], [96, 0.5]] as const) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    if (square) {
      canvas.width = canvas.height = size;
      const side = Math.min(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    } else {
      // Logos keep their shape: fit inside (size*2) × (size/2).
      const scale = Math.min((size * 2) / bitmap.width, size / 2 / bitmap.height, 1);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    let url = canvas.toDataURL("image/webp", quality);
    if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= IMAGE_MAX_CHARS) return url;
  }
  throw new Error("That picture is too detailed to shrink enough. Try another one.");
}

/** Scales a photo down to at most 1600 px on the long side, as JPEG, for the share-card cover. */
export async function fileToCover(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.86, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= 1_400_000) return blob;
  }
  throw new Error("That photo is too large. Try a smaller one.");
}

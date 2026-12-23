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

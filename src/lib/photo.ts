/** Progress photos are stored smaller than they come from the camera; the original is not kept. */

const LONG_SIDE = 2000;
const MAX_BYTES = 500 * 1024;
const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];

/** Size that fits into a square, never larger than the original. */
export function fitInside(width: number, height: number, longSide = LONG_SIDE): { width: number; height: number } {
  const scale = Math.min(1, longSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Makes a WebP of about half a megabyte at most. Throws when the browser cannot read the picture, e.g. HEIC. */
export async function compressPhoto(file: File): Promise<File> {
  // The rotation from the camera is applied, the rest of the metadata (place, device) is dropped.
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let blob = new Blob();
    for (let longSide = LONG_SIDE; ; longSide *= 0.8) {
      const { width, height } = fitInside(image.width, image.height, longSide);
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, width, height);
      for (const quality of QUALITIES) {
        blob = await toBlob(canvas, quality);
        if (blob.size <= MAX_BYTES) break;
      }
      if (blob.size <= MAX_BYTES || longSide < 1000) break;
    }
    const extension = blob.type === "image/webp" ? "webp" : "png";
    return new File([blob], `${file.name.replace(/\.[^.]*$/, "") || "photo"}.${extension}`, { type: blob.type });
  } finally {
    image.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("the picture was not encoded"))), "image/webp", quality));
}

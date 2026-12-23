// Makes phone photos and renders small enough to store: at most 2000 px on the long edge,
// JPEG at 0.85, on white so transparent PNGs do not turn black. Thumbnails are 480 px.

export const MAX_UPLOAD = 25 * 1024 * 1024;
export const MAX_PDF = 10 * 1024 * 1024;
export const FULL = 2000;
export const THUMB = 480;

/** The size to draw at: the long edge no more than max, never larger than the original. */
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

async function draw(file, max, quality) {
  const bitmap = await createImageBitmap(file);
  const size = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close?.();
  const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('That image could not be read.'))), 'image/jpeg', quality));
  return Object.assign(blob, size);
}

export const shrinkImage = (file) => draw(file, FULL, 0.85);
export const thumbOf = (file) => draw(file, THUMB, 0.8);

/** A stored thumbnail as a data URL, so it can be kept in the offline copy. */
export async function fetchAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Thumbnail not available.');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

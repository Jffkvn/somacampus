/** Longest side a photo of handwriting is reduced to: readable, but small to send. */
export const PHOTO_LONG_SIDE = 1600;
export const PHOTO_MAX_CHARS = 3_000_000;

/** Reduces a photo to a JPEG data URL so handwriting stays readable but the request stays small. */
export async function imageToDataUrl(image: Blob, name = 'photo'): Promise<string> {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, PHOTO_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare the photo.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.82);
  if (url.length > PHOTO_MAX_CHARS) throw new Error(`"${name}" is too large to read.`);
  return url;
}

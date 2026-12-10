import 'server-only';
import sharp from 'sharp';

/** Validate and normalise an uploaded photo (same rules as the member portal). Returns a WebP data URL, or null if invalid. */
export async function processPhoto(file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0 || file.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return null;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25_000_000 });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) return null;
    const out = await image.rotate().resize(480, 600, { fit: 'cover', position: 'centre' }).webp({ quality: 85 }).toBuffer();
    return 'data:image/webp;base64,' + out.toString('base64');
  } catch {
    return null;
  }
}

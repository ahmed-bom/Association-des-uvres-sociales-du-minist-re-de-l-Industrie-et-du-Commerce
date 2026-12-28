import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { rootDir } from '../db.js';

export const uploadsDir = path.join(rootDir, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif']);

// Resize an uploaded File to a stored JPEG; returns the filename (in uploads/).
export async function saveUpload(file) {
  if (!file || typeof file.arrayBuffer !== 'function') throw Object.assign(new Error("Fichier invalide"), { status: 400 });
  if (file.size > MAX_FILE_BYTES) throw Object.assign(new Error("L'image dépasse 8 Mo"), { status: 400 });
  const buffer = Buffer.from(await file.arrayBuffer());
  let meta;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw Object.assign(new Error("Image illisible ou format non supporté"), { status: 400 });
  }
  if (!ALLOWED_FORMATS.has(meta.format)) {
    throw Object.assign(new Error("Format d'image non supporté (JPEG, PNG ou WebP)"), { status: 400 });
  }
  const filename = `${randomBytes(16).toString('hex')}.jpg`;
  await sharp(buffer)
    .rotate()
    .resize({ width: 1200, withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 82 })
    .toFile(path.join(uploadsDir, filename));
  return filename;
}

export function deleteUpload(filename) {
  if (!filename || filename.startsWith('/')) return; // static / demo images are not deleted
  const target = path.join(uploadsDir, path.basename(filename));
  fs.rm(target, { force: true }, () => {});
}

export function uploadPath(filename) {
  return path.join(uploadsDir, path.basename(filename));
}

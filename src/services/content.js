import fs from 'node:fs';
import path from 'node:path';
import { db, rootDir } from '../db.js';
import { saveUpload } from './uploads.js';
import { slugify, toDbDateTime } from './promotions.js';

export const contentDir = path.join(rootDir, 'content');
export const contentFile = path.join(contentDir, 'promotions.json');
export const contentImagesDir = path.join(contentDir, 'images');

export function readContent() {
  if (!fs.existsSync(contentFile)) return [];
  return JSON.parse(fs.readFileSync(contentFile, 'utf8'));
}

export function writeContent(items) {
  fs.mkdirSync(contentDir, { recursive: true });
  fs.writeFileSync(contentFile, `${JSON.stringify(items, null, 2)}\n`);
}

// Copy an image into content/images/ so it ships with the repo.
export function copyContentImage(src) {
  const abs = path.resolve(src);
  if (!fs.existsSync(abs)) throw new Error(`Image introuvable : ${src}`);
  fs.mkdirSync(contentImagesDir, { recursive: true });
  const ext = path.extname(abs).toLowerCase();
  const base = slugify(path.basename(abs, ext)) || 'image';
  const buffer = fs.readFileSync(abs);
  for (let i = 1; ; i += 1) {
    const name = i === 1 ? `${base}${ext}` : `${base}-${i}${ext}`;
    const target = path.join(contentImagesDir, name);
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target, buffer);
      return `images/${name}`;
    }
    if (fs.readFileSync(target).equals(buffer)) return `images/${name}`;
  }
}

async function resolveImage(ref) {
  if (ref.startsWith('/')) return ref;
  const filePath = path.join(contentDir, ref);
  if (!fs.existsSync(filePath)) throw new Error(`Image introuvable : ${ref}`);
  const buffer = fs.readFileSync(filePath);
  return saveUpload({ size: buffer.length, arrayBuffer: async () => buffer });
}

// Import content/promotions.json into the database. Promotions are matched by title so
// re-running only updates fields and never duplicates images.
export async function loadContent() {
  const items = readContent();
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
  const findByTitle = db.prepare('SELECT id FROM promotions WHERE title = ?');
  const insertPromo = db.prepare(
    `INSERT INTO promotions (title, description, link, phone, location, category_id, starts_at, ends_at, status, featured, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const updatePromo = db.prepare(
    `UPDATE promotions SET description = ?, link = ?, phone = ?, location = ?, category_id = ?, starts_at = ?, ends_at = ?, status = ?, featured = ?, updated_at = datetime('now') WHERE id = ?`
  );
  const countImages = db.prepare('SELECT COUNT(*) AS n FROM promotion_images WHERE promotion_id = ?');
  const insertImage = db.prepare('INSERT INTO promotion_images (promotion_id, filename, sort_order) VALUES (?, ?, ?)');
  const findCategory = db.prepare('SELECT id FROM categories WHERE slug = ?');

  let created = 0;
  let updated = 0;
  for (const item of items) {
    if (!item.title) throw new Error("Une offre de content/promotions.json n'a pas de titre");
    const category = item.category ? findCategory.get(item.category) : null;
    if (item.category && !category) throw new Error(`Catégorie inconnue dans content/promotions.json : ${item.category}`);
    const startsAt = item.startsAt ? toDbDateTime(item.startsAt) : null;
    const endsAt = item.endsAt ? toDbDateTime(item.endsAt, true) : null;
    if (startsAt === undefined || endsAt === undefined) throw new Error(`Date invalide pour « ${item.title} »`);
    const status = ['draft', 'active', 'archived'].includes(item.status) ? item.status : 'active';
    const fields = [
      item.description || null,
      item.link || null,
      item.phone || null,
      item.location || null,
      category?.id ?? null,
      startsAt,
      endsAt,
      status,
      item.featured ? 1 : 0,
    ];
    let promoId;
    const existing = findByTitle.get(item.title);
    if (existing) {
      promoId = existing.id;
      updatePromo.run(...fields, promoId);
      updated += 1;
    } else {
      promoId = Number(insertPromo.run(item.title, ...fields, admin?.id ?? null).lastInsertRowid);
      created += 1;
    }
    if (countImages.get(promoId).n === 0) {
      for (const [index, ref] of (item.images || []).entries()) {
        insertImage.run(promoId, await resolveImage(ref), index);
      }
    }
  }
  return { created, updated, total: items.length };
}

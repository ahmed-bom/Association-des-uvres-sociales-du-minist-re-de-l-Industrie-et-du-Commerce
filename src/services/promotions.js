import { db } from '../db.js';

export function mapCategory(row) {
  if (!row || row.id == null) return null;
  return {
    id: row.category_id ?? row.id,
    name: row.category_name ?? row.name,
    slug: row.category_slug ?? row.slug,
    name_ar: row.category_name_ar ?? row.name_ar ?? null,
    description: row.category_description ?? row.description ?? null,
    image: row.category_image ?? row.image ?? null,
    sort_order: row.category_sort_order ?? row.sort_order ?? 0,
  };
}

// Visible to members: stored status 'active', already started, not yet ended.
export function computedStatus(promo) {
  if (promo.status === 'draft') return 'draft';
  if (promo.status === 'archived') return 'archived';
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  if (promo.starts_at && promo.starts_at > now) return 'scheduled';
  if (promo.ends_at && promo.ends_at <= now) return 'expired';
  return 'active';
}

export function isMemberVisible(promo) {
  return computedStatus(promo) === 'active';
}

function imageUrl(filename) {
  return filename.startsWith('/') ? filename : `/uploads/${filename}`;
}

export function serializePromotion(row, userId = null) {
  const images = db
    .prepare('SELECT id, filename, sort_order FROM promotion_images WHERE promotion_id = ? ORDER BY sort_order, id')
    .all(row.id)
    .map((img) => ({ id: img.id, url: imageUrl(img.filename), sort_order: img.sort_order }));
  const category = mapCategory(row);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    link: row.link,
    phone: row.phone,
    location: row.location,
    category,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    status: row.status,
    computed_status: computedStatus(row),
    featured: Boolean(row.featured),
    created_at: row.created_at,
    updated_at: row.updated_at,
    images,
    cover: images[0]?.url || category?.image || null,
    is_favorite: userId
      ? Boolean(db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND promotion_id = ?').get(userId, row.id))
      : false,
  };
}

const PROMO_SELECT = `
  SELECT p.*,
         c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
         c.name_ar AS category_name_ar, c.description AS category_description,
         c.image AS category_image, c.sort_order AS category_sort_order
  FROM promotions p
  LEFT JOIN categories c ON c.id = p.category_id
`;

export function getPromotionRow(id) {
  return db.prepare(`${PROMO_SELECT} WHERE p.id = ?`).get(id);
}

export function listMemberPromotions({ q = '', categorySlug = '', sort = 'newest', userId = null } = {}) {
  const clauses = [
    `p.status = 'active'`,
    `(p.starts_at IS NULL OR p.starts_at <= datetime('now'))`,
    `(p.ends_at IS NULL OR p.ends_at > datetime('now'))`,
  ];
  const params = [];
  if (categorySlug) {
    clauses.push('c.slug = ?');
    params.push(categorySlug);
  }
  if (q) {
    clauses.push('(p.title LIKE ? COLLATE NOCASE OR p.description LIKE ? COLLATE NOCASE OR p.location LIKE ? COLLATE NOCASE)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const order =
    sort === 'ending'
      ? 'p.featured DESC, (p.ends_at IS NULL) ASC, p.ends_at ASC, p.created_at DESC'
      : 'p.featured DESC, p.created_at DESC, p.id DESC';
  return db
    .prepare(`${PROMO_SELECT} WHERE ${clauses.join(' AND ')} ORDER BY ${order} LIMIT 200`)
    .all(...params)
    .map((row) => serializePromotion(row, userId));
}

export function listAdminPromotions({ q = '', userId = null } = {}) {
  const params = [];
  let where = '';
  if (q) {
    where = 'WHERE (p.title LIKE ? COLLATE NOCASE OR p.description LIKE ? COLLATE NOCASE OR p.location LIKE ? COLLATE NOCASE)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  return db
    .prepare(`${PROMO_SELECT} ${where} ORDER BY p.featured DESC, p.created_at DESC, p.id DESC LIMIT 500`)
    .all(...params)
    .map((row) => serializePromotion(row, userId));
}

// Accept date / datetime-local / ISO inputs, store as UTC 'YYYY-MM-DD HH:MM:SS'.
export function toDbDateTime(value, endOfDay = false) {
  if (!value) return null;
  let text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(text)) return text.length === 19 ? text : `${text}:00`; // already DB format (UTC)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) text += endOfDay ? 'T23:59:59' : 'T00:00:00';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return undefined; // signals invalid input
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'categorie';
}

import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { createInviteCode } from '../services/invites.js';
import {
  getPromotionRow,
  listAdminPromotions,
  mapCategory,
  serializePromotion,
  slugify,
  toDbDateTime,
} from '../services/promotions.js';
import { deleteUpload, saveUpload } from '../services/uploads.js';

const updateUserSchema = z.object({ status: z.enum(['active', 'disabled']) });

function error(c, code, message, status, details) {
  return c.json({ error: { code, message, ...(details ? { details } : {}) } }, status);
}
function validationError(c, err) {
  const details = err.issues.map((i) => ({ field: i.path.join('.') || '_', message: i.message }));
  return error(c, 'validation', 'Certains champs sont invalides', 400, details);
}
const emptyToNull = (v) => (v === '' || v === undefined ? null : v);

const promotionSchema = z.object({
  title: z.string().trim().min(2, 'Le titre est trop court').max(120, 'Le titre est trop long'),
  description: z.preprocess(emptyToNull, z.string().max(3000).nullable().optional()),
  link: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().max(40).nullable().optional()),
  location: z.preprocess(emptyToNull, z.string().max(160).nullable().optional()),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  startsAt: z.preprocess(emptyToNull, z.string().nullable().optional()),
  endsAt: z.preprocess(emptyToNull, z.string().nullable().optional()),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  featured: z.coerce.boolean().optional().default(false),
});

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Le nom est requis').max(120),
  nameAr: z.preprocess(emptyToNull, z.string().max(200).nullable().optional()),
  description: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  slug: z.preprocess(emptyToNull, z.string().max(80).nullable().optional()),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

function parsePromotionBody(body) {
  const parsed = promotionSchema.safeParse({
    ...body,
    categoryId: body.categoryId === '' || body.categoryId === undefined ? null : body.categoryId,
    featured: body.featured === true || body.featured === 'true' || body.featured === '1' || body.featured === 1,
  });
  if (!parsed.success) return { error: parsed.error };
  const data = parsed.data;
  let link = data.link || null;
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  if (link) {
    try {
      new URL(link);
    } catch {
      return { error: Object.assign(new Error('bad_link'), { issues: [{ path: ['link'], message: "Lien invalide (ex : https://exemple.com)" }] }) };
    }
  }
  const startsAt = toDbDateTime(data.startsAt);
  const endsAt = toDbDateTime(data.endsAt, true);
  if (startsAt === undefined || endsAt === undefined) {
    return { error: Object.assign(new Error('bad_date'), { issues: [{ path: ['startsAt'], message: 'Date invalide' }] }) };
  }
  if (startsAt && endsAt && endsAt < startsAt) {
    return { error: Object.assign(new Error('bad_range'), { issues: [{ path: ['endsAt'], message: "La date de fin doit être après la date de début" }] }) };
  }
  if (data.categoryId && !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(data.categoryId)) {
    return { error: Object.assign(new Error('bad_category'), { issues: [{ path: ['categoryId'], message: 'Catégorie introuvable' }] }) };
  }
  return {
    data: {
      title: data.title,
      description: data.description || null,
      link,
      phone: data.phone || null,
      location: data.location || null,
      categoryId: data.categoryId || null,
      startsAt,
      endsAt,
      status: data.status,
      featured: data.featured ? 1 : 0,
    },
  };
}

export const adminRoutes = new Hono();
adminRoutes.use(requireAdmin);

// ---------- Users ----------
adminRoutes.get('/users', (c) => {
  const status = c.req.query('status');
  const q = c.req.query('q');
  const clauses = [];
  const params = [];
  if (status === 'active' || status === 'disabled') {
    clauses.push('status = ?');
    params.push(status);
  }
  if (q) {
    clauses.push('(name LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const users = db
    .prepare(`SELECT id, name, email, role, status, created_at FROM users${where} ORDER BY created_at DESC, id DESC LIMIT 500`)
    .all(...params);
  return c.json({ users });
});

adminRoutes.patch('/users/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) return error(c, 'not_found', 'Utilisateur introuvable', 404);
  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return error(c, 'validation', 'Statut invalide', 400);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return error(c, 'not_found', 'Utilisateur introuvable', 404);
  if (user.id === c.get('user').id) {
    return error(c, 'self_update', 'Vous ne pouvez pas modifier votre propre compte depuis cette page', 400);
  }
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(parsed.data.status, id);
  if (parsed.data.status === 'disabled') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  const updated = db.prepare('SELECT id, name, email, role, status, created_at FROM users WHERE id = ?').get(id);
  return c.json({ user: updated });
});

// ---------- Invite codes ----------
const inviteSchema = z.object({
  note: z.preprocess(emptyToNull, z.string().max(200).nullable().optional()),
  expiresAt: z.preprocess(emptyToNull, z.string().nullable().optional()),
});

adminRoutes.get('/invites', (c) => {
  const invites = db
    .prepare(
      `SELECT i.id, i.note, i.created_at, i.expires_at, i.used_at,
              u.name AS used_by_name, u.email AS used_by_email
       FROM invite_codes i
       LEFT JOIN users u ON u.id = i.used_by
       ORDER BY i.created_at DESC, i.id DESC LIMIT 500`
    )
    .all()
    .map((inv) => {
      const expired = !inv.used_at && inv.expires_at && inv.expires_at <= new Date().toISOString().slice(0, 19).replace('T', ' ');
      return {
        id: inv.id,
        note: inv.note,
        created_at: inv.created_at,
        expires_at: inv.expires_at,
        used_at: inv.used_at,
        used_by_name: inv.used_by_name,
        used_by_email: inv.used_by_email,
        status: inv.used_at ? 'used' : expired ? 'expired' : 'available',
      };
    });
  return c.json({ invites });
});

adminRoutes.post('/invites', async (c) => {
  const parsed = inviteSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return validationError(c, parsed.error);
  const expiresAt = toDbDateTime(parsed.data.expiresAt || null, true);
  if (expiresAt === undefined) return error(c, 'validation', "Date d'expiration invalide", 400);
  const code = createInviteCode({ note: parsed.data.note || null, createdBy: c.get('user').id, expiresAt });
  return c.json({ code }, 201);
});

adminRoutes.delete('/invites/:id', (c) => {
  const id = Number(c.req.param('id'));
  const invite = Number.isInteger(id) ? db.prepare('SELECT * FROM invite_codes WHERE id = ?').get(id) : null;
  if (!invite) return error(c, 'not_found', 'Invitation introuvable', 404);
  if (invite.used_by) return error(c, 'already_used', 'Cette invitation a déjà été utilisée', 409);
  db.prepare('DELETE FROM invite_codes WHERE id = ?').run(id);
  return c.json({ ok: true });
});

// ---------- Categories ----------
adminRoutes.get('/categories', (c) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all().map(mapCategory);
  return c.json({ categories });
});

async function parseCategoryForm(c) {
  const contentType = c.req.header('content-type') || '';
  let body = {};
  let imageFile = null;
  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.parseBody().catch(() => ({}));
    body = form;
    if (form.image instanceof File && form.image.size > 0) imageFile = form.image;
  } else {
    body = (await c.req.json().catch(() => ({}))) || {};
  }
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) return { error: parsed.error };
  return { data: parsed.data, imageFile };
}

adminRoutes.post('/categories', async (c) => {
  const { data, imageFile, error: err } = await parseCategoryForm(c);
  if (err) return validationError(c, err);
  const slug = data.slug ? slugify(data.slug) : slugify(data.name);
  if (db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(slug)) {
    return error(c, 'slug_taken', 'Ce slug est déjà utilisé', 409);
  }
  let image = null;
  if (imageFile) {
    try {
      image = `/uploads/${await saveUpload(imageFile)}`;
    } catch (e) {
      return error(c, 'upload_failed', e.message, e.status || 400);
    }
  }
  const { lastInsertRowid } = db
    .prepare('INSERT INTO categories (name, slug, name_ar, description, image, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
    .run(data.name, slug, data.nameAr || null, data.description || null, image, data.sortOrder || 0);
  const category = mapCategory(db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(lastInsertRowid)));
  return c.json({ category }, 201);
});

adminRoutes.patch('/categories/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const existing = Number.isInteger(id) ? db.prepare('SELECT * FROM categories WHERE id = ?').get(id) : null;
  if (!existing) return error(c, 'not_found', 'Catégorie introuvable', 404);
  const { data, imageFile, error: err } = await parseCategoryForm(c);
  if (err) return validationError(c, err);
  const slug = data.slug ? slugify(data.slug) : existing.slug;
  const clash = db.prepare('SELECT 1 FROM categories WHERE slug = ? AND id != ?').get(slug, id);
  if (clash) return error(c, 'slug_taken', 'Ce slug est déjà utilisé', 409);
  let image = existing.image;
  if (imageFile) {
    try {
      image = `/uploads/${await saveUpload(imageFile)}`;
      deleteUpload(existing.image?.replace('/uploads/', ''));
    } catch (e) {
      return error(c, 'upload_failed', e.message, e.status || 400);
    }
  }
  db.prepare('UPDATE categories SET name = ?, slug = ?, name_ar = ?, description = ?, image = ?, sort_order = ? WHERE id = ?')
    .run(data.name, slug, data.nameAr || null, data.description || null, image, data.sortOrder || 0, id);
  return c.json({ category: mapCategory(db.prepare('SELECT * FROM categories WHERE id = ?').get(id)) });
});

adminRoutes.delete('/categories/:id', (c) => {
  const id = Number(c.req.param('id'));
  const existing = Number.isInteger(id) ? db.prepare('SELECT * FROM categories WHERE id = ?').get(id) : null;
  if (!existing) return error(c, 'not_found', 'Catégorie introuvable', 404);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id); // promotions keep NULL category via FK
  if (existing.image?.startsWith('/uploads/')) deleteUpload(existing.image.replace('/uploads/', ''));
  return c.json({ ok: true });
});

// ---------- Promotions ----------
adminRoutes.get('/promotions', (c) => {
  const promotions = listAdminPromotions({ q: c.req.query('q') || '', userId: c.get('user').id });
  return c.json({ promotions });
});

adminRoutes.post('/promotions', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return error(c, 'validation', 'Corps de requête invalide', 400);
  const { data, error: err } = parsePromotionBody(body);
  if (err) return validationError(c, err);
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO promotions (title, description, link, phone, location, category_id, starts_at, ends_at, status, featured, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(data.title, data.description, data.link, data.phone, data.location, data.categoryId, data.startsAt, data.endsAt, data.status, data.featured, c.get('user').id);
  return c.json({ promotion: serializePromotion(getPromotionRow(Number(lastInsertRowid)), c.get('user').id) }, 201);
});

adminRoutes.patch('/promotions/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const existing = Number.isInteger(id) ? getPromotionRow(id) : null;
  if (!existing) return error(c, 'not_found', 'Promotion introuvable', 404);
  const body = await c.req.json().catch(() => null);
  if (!body) return error(c, 'validation', 'Corps de requête invalide', 400);
  // PATCH accepts partial fields: fill missing ones from the existing row.
  const { data, error: err } = parsePromotionBody({
    title: existing.title,
    description: existing.description || '',
    link: existing.link || '',
    phone: existing.phone || '',
    location: existing.location || '',
    categoryId: existing.category_id ?? '',
    startsAt: existing.starts_at || '',
    endsAt: existing.ends_at || '',
    status: existing.status,
    featured: Boolean(existing.featured),
    ...body,
  });
  if (err) return validationError(c, err);
  db.prepare(
    `UPDATE promotions SET title = ?, description = ?, link = ?, phone = ?, location = ?, category_id = ?,
     starts_at = ?, ends_at = ?, status = ?, featured = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(data.title, data.description, data.link, data.phone, data.location, data.categoryId, data.startsAt, data.endsAt, data.status, data.featured, id);
  return c.json({ promotion: serializePromotion(getPromotionRow(id), c.get('user').id) });
});

adminRoutes.delete('/promotions/:id', (c) => {
  const id = Number(c.req.param('id'));
  const existing = Number.isInteger(id) ? getPromotionRow(id) : null;
  if (!existing) return error(c, 'not_found', 'Promotion introuvable', 404);
  const images = db.prepare('SELECT filename FROM promotion_images WHERE promotion_id = ?').all(id);
  db.prepare('DELETE FROM promotions WHERE id = ?').run(id);
  for (const img of images) deleteUpload(img.filename);
  return c.json({ ok: true });
});

adminRoutes.post('/promotions/:id/images', async (c) => {
  const id = Number(c.req.param('id'));
  const existing = Number.isInteger(id) ? getPromotionRow(id) : null;
  if (!existing) return error(c, 'not_found', 'Promotion introuvable', 404);
  const form = await c.req.parseBody().catch(() => ({}));
  const files = Object.values(form).flat().filter((f) => f instanceof File && f.size > 0);
  if (!files.length) return error(c, 'validation', 'Aucune image reçue', 400);
  if (files.length > 6) return error(c, 'validation', '6 images maximum par envoi', 400);
  const nextOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM promotion_images WHERE promotion_id = ?').get(id).n;
  const saved = [];
  try {
    for (const [i, file] of files.entries()) {
      const filename = await saveUpload(file);
      const { lastInsertRowid } = db
        .prepare('INSERT INTO promotion_images (promotion_id, filename, sort_order) VALUES (?, ?, ?)')
        .run(id, filename, nextOrder + i);
      saved.push({ id: Number(lastInsertRowid), filename });
    }
  } catch (e) {
    for (const img of saved) deleteUpload(img.filename);
    return error(c, 'upload_failed', e.message, e.status || 400);
  }
  return c.json({ promotion: serializePromotion(getPromotionRow(id), c.get('user').id) }, 201);
});

adminRoutes.delete('/promotions/:id/images/:imageId', (c) => {
  const id = Number(c.req.param('id'));
  const imageId = Number(c.req.param('imageId'));
  const image = db.prepare('SELECT * FROM promotion_images WHERE id = ? AND promotion_id = ?').get(imageId, id);
  if (!image) return error(c, 'not_found', 'Image introuvable', 404);
  db.prepare('DELETE FROM promotion_images WHERE id = ?').run(imageId);
  deleteUpload(image.filename);
  return c.json({ ok: true });
});

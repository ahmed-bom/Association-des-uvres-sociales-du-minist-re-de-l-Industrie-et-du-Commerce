import { Hono } from 'hono';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  getPromotionRow,
  isMemberVisible,
  listMemberPromotions,
  mapCategory,
  serializePromotion,
} from '../services/promotions.js';

export const promotionRoutes = new Hono();

function notFound(c, message = 'Promotion introuvable') {
  return c.json({ error: { code: 'not_found', message } }, 404);
}

// GET /api/categories — the association's programmes (public, used on the landing page).
promotionRoutes.get('/categories', (c) => {
  const categories = db
    .prepare('SELECT * FROM categories ORDER BY sort_order, name')
    .all()
    .map(mapCategory);
  return c.json({ categories });
});

// --- Member browsing (auth required) ---
promotionRoutes.use('/promotions', requireAuth);
promotionRoutes.use('/promotions/*', requireAuth);
promotionRoutes.use('/favorites', requireAuth);
promotionRoutes.use('/favorites/*', requireAuth);

promotionRoutes.get('/promotions', (c) => {
  const user = c.get('user');
  const promotions = listMemberPromotions({
    q: c.req.query('q') || '',
    categorySlug: c.req.query('category') || '',
    sort: c.req.query('sort') === 'ending' ? 'ending' : 'newest',
    userId: user.id,
  });
  return c.json({ promotions });
});

promotionRoutes.get('/promotions/:id', (c) => {
  const id = Number(c.req.param('id'));
  const row = Number.isInteger(id) && id > 0 ? getPromotionRow(id) : null;
  if (!row) return notFound(c);
  const user = c.get('user');
  if (!isMemberVisible(row) && user.role !== 'admin') return notFound(c);
  return c.json({ promotion: serializePromotion(row, user.id) });
});

// --- Favorites ---
promotionRoutes.get('/favorites', (c) => {
  const user = c.get('user');
  const rows = db
    .prepare(
      `SELECT p.*,
              c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
              c.name_ar AS category_name_ar, c.description AS category_description,
              c.image AS category_image, c.sort_order AS category_sort_order
       FROM favorites f
       JOIN promotions p ON p.id = f.promotion_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE f.user_id = ?
         AND p.status = 'active'
         AND (p.starts_at IS NULL OR p.starts_at <= datetime('now'))
         AND (p.ends_at IS NULL OR p.ends_at > datetime('now'))
       ORDER BY f.created_at DESC`
    )
    .all(user.id);
  return c.json({ promotions: rows.map((row) => serializePromotion(row, user.id)) });
});

promotionRoutes.post('/favorites/:id', (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const row = Number.isInteger(id) && id > 0 ? getPromotionRow(id) : null;
  if (!row || !isMemberVisible(row)) return notFound(c);
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, promotion_id) VALUES (?, ?)').run(user.id, id);
  return c.json({ ok: true, favorited: true });
});

promotionRoutes.delete('/favorites/:id', (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  if (Number.isInteger(id) && id > 0) {
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND promotion_id = ?').run(user.id, id);
  }
  return c.json({ ok: true, favorited: false });
});

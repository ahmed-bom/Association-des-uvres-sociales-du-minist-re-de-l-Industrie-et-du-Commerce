import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import { db } from '../db.js';

export const SESSION_COOKIE = 'session';
const SESSION_DAYS = 30;

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isProduction(),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export function createSession(userId) {
  const id = randomBytes(32).toString('hex');
  db.prepare(`
    INSERT INTO sessions (id, user_id, expires_at)
    VALUES (?, ?, datetime('now', ?))
  `).run(id, userId, `+${SESSION_DAYS} days`);
  return id;
}

export function destroySession(id) {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

export function setSessionCookie(c, sessionId) {
  setCookie(c, SESSION_COOKIE, sessionId, cookieOptions());
}

export function clearSessionCookie(c) {
  deleteCookie(c, SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: isProduction(),
  });
}

export async function loadUser(c, next) {
  const id = getCookie(c, SESSION_COOKIE);
  if (id) {
    const user = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.role, u.status, u.created_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > datetime('now')
      `)
      .get(id);
    if (user && user.status === 'active') c.set('user', user);
  }
  await next();
}

export const requireAuth = async (c, next) => {
  if (!c.get('user')) {
    return c.json({ error: { code: 'unauthorized', message: 'Authentification requise' } }, 401);
  }
  await next();
};

export const requireAdmin = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: { code: 'unauthorized', message: 'Authentification requise' } }, 401);
  }
  if (user.role !== 'admin') {
    return c.json({ error: { code: 'forbidden', message: 'Accès réservé aux administrateurs' } }, 403);
  }
  await next();
};
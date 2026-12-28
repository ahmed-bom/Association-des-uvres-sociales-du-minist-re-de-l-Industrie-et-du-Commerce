import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { z } from 'zod';
import { db } from '../db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  SESSION_COOKIE,
  createSession,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
} from '../middleware/auth.js';
import { findValidInvite, consumeInvite } from '../services/invites.js';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Le nom doit contenir au moins 2 caractères').max(80, 'Le nom est trop long'),
  email: z.email('Adresse email invalide').transform((value) => value.toLowerCase()),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères').max(200),
  inviteCode: z.string().trim().min(6, "Code d'invitation invalide"),
});

const loginSchema = z.object({
  email: z.email('Adresse email invalide').transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Mot de passe requis'),
});

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    created_at: user.created_at,
  };
}

function validationError(c, error) {
  const details = error.issues.map((issue) => ({
    field: issue.path.join('.') || '_',
    message: issue.message,
  }));
  return c.json({ error: { code: 'validation', message: 'Certains champs sont invalides', details } }, 400);
}

export const authRoutes = new Hono();

authRoutes.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return validationError(c, parsed.error);
  const { name, email, password, inviteCode } = parsed.data;

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    return c.json(
      { error: { code: 'email_taken', message: 'Un compte existe déjà avec cette adresse email' } },
      409
    );
  }

  const invite = findValidInvite(inviteCode);
  if (!invite) {
    return c.json(
      { error: { code: 'invalid_invite', message: "Code d'invitation invalide, expiré ou déjà utilisé" } },
      400
    );
  }

  let userId;
  try {
    userId = db.transaction(() => {
      const { lastInsertRowid } = db
        .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
        .run(name, email, hashPassword(password));
      const consumed = consumeInvite(invite.id, Number(lastInsertRowid));
      if (!consumed) throw Object.assign(new Error('invite_consumed'), { handled: true });
      return Number(lastInsertRowid);
    })();
  } catch (err) {
    if (err.handled) {
      return c.json(
        { error: { code: 'invalid_invite', message: "Ce code d'invitation vient d'être utilisé" } },
        409
      );
    }
    if (String(err.message).includes('UNIQUE')) {
      return c.json(
        { error: { code: 'email_taken', message: 'Un compte existe déjà avec cette adresse email' } },
        409
      );
    }
    throw err;
  }

  setSessionCookie(c, createSession(userId));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return c.json({ user: publicUser(user) }, 201);
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return validationError(c, parsed.error);
  const { email, password } = parsed.data;

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return c.json({ error: { code: 'invalid_credentials', message: 'Email ou mot de passe incorrect' } }, 401);
  }
  if (user.status !== 'active') {
    return c.json(
      { error: { code: 'disabled', message: 'Ce compte a été désactivé. Contactez un administrateur.' } },
      403
    );
  }

  setSessionCookie(c, createSession(user.id));
  return c.json({ user: publicUser(user) });
});

authRoutes.post('/logout', (c) => {
  const id = getCookie(c, SESSION_COOKIE);
  if (id) destroySession(id);
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', (c) => {
  const user = c.get('user');
  return c.json({ user: user ? publicUser(user) : null });
});
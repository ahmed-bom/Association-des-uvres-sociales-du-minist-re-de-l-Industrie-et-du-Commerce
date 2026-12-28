import { db } from './db.js';
import { hashPassword } from './utils/password.js';
import { createInviteCode } from './services/invites.js';
import { loadContent } from './services/content.js';

export function createAdmin({ email, password, name = 'Admin' }) {
  const { lastInsertRowid } = db
    .prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')")
    .run(name, email, hashPassword(password));
  const id = Number(lastInsertRowid);
  const code = createInviteCode({ note: 'Code initial (seed)', createdBy: id });
  return { id, code };
}

// First boot on a fresh database: create the admin from env vars and load tracked content.
export async function bootstrap() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = process.env.ADMIN_NAME || 'Admin';
  const hasAdmin = db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!hasAdmin && email && password) {
    if (password.length < 8) {
      console.error('[bootstrap] ADMIN_PASSWORD ignoré : 8 caractères minimum');
    } else {
      const { code } = createAdmin({ email, password, name });
      console.log(`[bootstrap] Compte admin créé : ${email}`);
      console.log(`[bootstrap] Code d'invitation initial : ${code}`);
    }
  }
  if (db.prepare('SELECT COUNT(*) AS n FROM promotions').get().n === 0) {
    try {
      const { created } = await loadContent();
      if (created) console.log(`[bootstrap] ${created} offre(s) chargée(s) depuis content/promotions.json`);
    } catch (err) {
      console.error(`[bootstrap] Chargement du contenu impossible : ${err.message}`);
    }
  }
}

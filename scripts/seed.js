import { db } from '../src/db.js';
import { hashPassword } from '../src/utils/password.js';
import { createInviteCode } from '../src/services/invites.js';
import { getArg } from '../src/utils/cli.js';

const email = (getArg('email') || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = getArg('password') || process.env.ADMIN_PASSWORD || '';
const name = getArg('name') || process.env.ADMIN_NAME || 'Admin';

if (!email || !password) {
  console.error('Usage: npm run seed -- --email admin@example.com --password "motdepasse" [--name "Admin"]');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Le mot de passe doit contenir au moins 8 caractères.');
  process.exit(1);
}

if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
  console.error(`Un compte existe déjà avec l'email ${email}.`);
  process.exit(1);
}

const { lastInsertRowid } = db
  .prepare("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')")
  .run(name, email, hashPassword(password));

const code = createInviteCode({ note: 'Code initial (seed)', createdBy: Number(lastInsertRowid) });

console.log('Compte admin créé :');
console.log(`  Email       : ${email}`);
console.log(`  Nom         : ${name}`);
console.log('');
console.log("Code d'invitation (à usage unique) :");
console.log(`  ${code}`);
console.log('');
console.log('Connectez-vous sur http://localhost:3000 puis communiquez ce code à la personne invitée.');
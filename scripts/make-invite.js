import { db } from '../src/db.js';
import { createInviteCode } from '../src/services/invites.js';
import { getArg } from '../src/utils/cli.js';

const note = getArg('note');
const expires = getArg('expires');

if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) {
  console.error("Date d'expiration invalide. Format attendu : AAAA-MM-JJ (ex: --expires 2026-12-31)");
  process.exit(1);
}

const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();

const code = createInviteCode({
  note: note || null,
  createdBy: admin ? admin.id : null,
  expiresAt: expires ? `${expires} 23:59:59` : null,
});

console.log("Nouveau code d'invitation (à usage unique) :");
console.log(`  ${code}`);
if (note) console.log(`  Note    : ${note}`);
if (expires) console.log(`  Expire le : ${expires}`);
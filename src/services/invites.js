import { createHash, randomBytes } from 'node:crypto';
import { db } from '../db.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeCode(code) {
  return String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashCode(code) {
  return createHash('sha256').update(normalizeCode(code)).digest('hex');
}

export function generateCode() {
  const bytes = randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i += 1) raw += ALPHABET[bytes[i] % ALPHABET.length];
  return raw.match(/.{4}/g).join('-');
}

export function createInviteCode({ note = null, createdBy = null, expiresAt = null } = {}) {
  const code = generateCode();
  db.prepare(
    'INSERT INTO invite_codes (code_hash, note, created_by, expires_at) VALUES (?, ?, ?, ?)'
  ).run(hashCode(code), note, createdBy, expiresAt);
  return code;
}

export function findValidInvite(code) {
  return db
    .prepare(`
      SELECT * FROM invite_codes
      WHERE code_hash = ?
        AND used_by IS NULL
        AND (expires_at IS NULL OR expires_at > datetime('now'))
    `)
    .get(hashCode(code));
}

export function consumeInvite(inviteId, userId) {
  const result = db
    .prepare(`
      UPDATE invite_codes
      SET used_by = ?, used_at = datetime('now')
      WHERE id = ? AND used_by IS NULL
    `)
    .run(userId, inviteId);
  return result.changes === 1;
}
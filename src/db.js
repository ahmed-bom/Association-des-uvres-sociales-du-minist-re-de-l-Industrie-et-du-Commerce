import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from './data/categories.js';

export const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const dataDir = path.join(rootDir, 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'app.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invite_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash  TEXT NOT NULL UNIQUE,
  note       TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  used_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  used_at    TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_invites_single_use
  ON invite_codes(used_by) WHERE used_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  name_ar     TEXT,
  description TEXT,
  image       TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS promotions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  description TEXT,
  link        TEXT,
  phone       TEXT,
  location    TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  starts_at   TEXT,
  ends_at     TEXT,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  featured    INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS promotion_images (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  promotion_id INTEGER NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  filename     TEXT NOT NULL,
  sort_order   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  promotion_id INTEGER NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, promotion_id)
);
`);

// Migrations for databases created before these columns existed.
const categoryColumns = db.prepare(`PRAGMA table_info(categories)`).all().map((c) => c.name);
for (const [column, ddl] of [
  ['name_ar', 'TEXT'],
  ['description', 'TEXT'],
  ['image', 'TEXT'],
  ['sort_order', 'INTEGER NOT NULL DEFAULT 0'],
]) {
  if (!categoryColumns.includes(column)) db.exec(`ALTER TABLE categories ADD COLUMN ${column} ${ddl}`);
}

// Seed the association's programmes once (skipped afterwards so admin edits persist).
if (db.prepare('SELECT COUNT(*) AS n FROM categories').get().n === 0) {
  const insert = db.prepare(
    'INSERT INTO categories (name, slug, name_ar, description, image, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );
  db.transaction(() => {
    CATEGORIES.forEach((cat, index) => {
      insert.run(cat.name, cat.slug, cat.nameAr, cat.description, `/img/categories/${cat.slug}.jpg`, index + 1);
    });
  })();
}
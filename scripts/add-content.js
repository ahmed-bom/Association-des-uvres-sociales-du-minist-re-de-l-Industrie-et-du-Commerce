import { db } from '../src/db.js';
import { getArg, getArgs, hasFlag } from '../src/utils/cli.js';
import { copyContentImage, loadContent, readContent, writeContent } from '../src/services/content.js';
import { toDbDateTime } from '../src/services/promotions.js';

const usage = `Usage : npm run content:add -- --title "Titre" [--category slug] [--description "..."]
       [--image photo.jpg ...] [--link https://...] [--phone ...] [--location ...]
       [--starts AAAA-MM-JJ] [--ends AAAA-MM-JJ] [--featured] [--status active|draft|archived]`;

const title = (getArg('title') || '').trim();
const items = readContent();
const existing = items.find((item) => item.title === title);

if (!title) {
  console.error(usage);
  process.exit(1);
}

const category = getArg('category') ?? existing?.category ?? null;
if (category && !db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(category)) {
  const slugs = db.prepare('SELECT slug FROM categories ORDER BY sort_order').all().map((c) => c.slug).join(', ');
  console.error(`Catégorie inconnue : ${category}\nCatégories disponibles : ${slugs}`);
  process.exit(1);
}

const startsAt = getArg('starts') ?? existing?.startsAt ?? null;
const endsAt = getArg('ends') ?? existing?.endsAt ?? null;
if ((startsAt && toDbDateTime(startsAt) === undefined) || (endsAt && toDbDateTime(endsAt, true) === undefined)) {
  console.error('Date invalide (format attendu : AAAA-MM-JJ ou AAAA-MM-JJ HH:MM)');
  process.exit(1);
}

const status = getArg('status') || existing?.status || 'active';
if (!['draft', 'active', 'archived'].includes(status)) {
  console.error('Statut invalide (draft, active ou archived)');
  process.exit(1);
}

let images = [];
for (const src of getArgs('image')) {
  if (src.startsWith('/')) {
    images.push(src);
    continue;
  }
  try {
    images.push(copyContentImage(src));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
if (!images.length && existing?.images?.length) images = existing.images;

const entry = {
  title,
  category,
  description: getArg('description') ?? existing?.description ?? null,
  link: getArg('link') ?? existing?.link ?? null,
  phone: getArg('phone') ?? existing?.phone ?? null,
  location: getArg('location') ?? existing?.location ?? null,
  startsAt,
  endsAt,
  status,
  featured: hasFlag('featured') || Boolean(existing?.featured),
  images,
};

writeContent(existing ? items.map((item) => (item.title === title ? entry : item)) : [...items, entry]);

try {
  await loadContent();
} catch (err) {
  console.error(`Échec de la synchronisation : ${err.message}`);
  process.exit(1);
}

console.log(`${existing ? 'Offre mise à jour' : 'Offre ajoutée'} : ${title}`);
console.log('  content/promotions.json mis à jour et synchronisé avec la base.');

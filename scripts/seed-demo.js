import { db } from '../src/db.js';

// Demo promotions so members can see the board populated. Re-running replaces them.
const DEMOS = [
  {
    title: 'ASS Travel — Séjour découverte au Maroc',
    categorySlug: 'travel',
    description:
      'Circuits et séjours organisés par notre agence partenaire AOS-MIC Smart Travel, à des tarifs négociés pour les membres adhérents. Vol, hôtels et excursions inclus selon le programme choisi.',
    featured: 1,
    endsAt: '2027-03-31 23:59:59',
  },
  {
    title: 'Ma santé — Bilan de santé annuel à prix réduit',
    categorySlug: 'sante',
    description:
      'Bilan complet (analyses, consultation) dans nos centres partenaires, avec une prise en charge avantageuse pour les membres. Présentez votre carte d\'adhérent.',
    featured: 1,
    endsAt: '2027-06-30 23:59:59',
  },
  {
    title: 'Équipement habitat — Électroménager jusqu\'à -30 %',
    categorySlug: 'equipement-habitat',
    description:
      'Réfrigérateurs, machines à laver, climatiseurs et petit électroménager des grandes marques, à des prix négociés pour les membres. Livraison et installation selon conditions en magasin.',
    featured: 0,
    endsAt: '2027-02-28 23:59:59',
  },
  {
    title: 'Sport pour tous — Abonnement salle de sport partenaire',
    categorySlug: 'sport',
    description:
      'Accès illimité aux salles partenaires et aux cours collectifs, avec un tarif préférentiel pour les membres et leurs familles.',
    featured: 0,
    endsAt: '2027-12-31 23:59:59',
  },
];

const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
if (!admin) {
  console.error('Aucun admin en base — lancez d\'abord : npm run seed -- --email ... --password ...');
  process.exit(1);
}

db.prepare(`DELETE FROM promotions WHERE title IN (${DEMOS.map(() => '?').join(', ')})`).run(...DEMOS.map((d) => d.title));

const insertPromo = db.prepare(
  `INSERT INTO promotions (title, description, category_id, ends_at, status, featured, created_by)
   VALUES (?, ?, ?, ?, 'active', ?, ?)`
);
const insertImage = db.prepare('INSERT INTO promotion_images (promotion_id, filename, sort_order) VALUES (?, ?, 0)');

for (const demo of DEMOS) {
  const category = db.prepare('SELECT id, image FROM categories WHERE slug = ?').get(demo.categorySlug);
  const { lastInsertRowid } = insertPromo.run(
    demo.title,
    demo.description,
    category?.id ?? null,
    demo.endsAt,
    demo.featured,
    admin.id
  );
  // Reuse the programme artwork as a placeholder cover (served from /img, not /uploads).
  if (category?.image) insertImage.run(Number(lastInsertRowid), category.image);
  console.log(`Offre démo créée : ${demo.title}`);
}
console.log('\nExemples à remplacer par les vraies offres via /admin/promotions.html');

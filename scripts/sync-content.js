import { loadContent } from '../src/services/content.js';

const { created, updated, total } = await loadContent();
console.log(`Contenu synchronisé : ${total} offre(s) dans content/promotions.json (${created} créée(s), ${updated} mise(s) à jour).`);

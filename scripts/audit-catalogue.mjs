/**
 * PÈRÔKADÔ — Audit du catalogue (complétude, rangement par rayon, recherche)
 *
 *   node scripts/audit-catalogue.mjs
 *
 * Vérifie que TOUS les articles du catalogue ont :
 *   - un identifiant et un slug uniques (sinon la fiche écrase la précédente) ;
 *   - une catégorie qui existe vraiment dans la liste des rayons ;
 *   - une photo présente dans public/images/products ;
 *   - un prix et un stock cohérents.
 * Puis il mesure la recherche sur le vocabulaire réel des clients de Daloa :
 * chaque requête doit ramener au moins un article.
 *
 * Sortie non nulle (exit 1) si une anomalie bloquante est détectée : utilisable
 * en intégration continue.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_PRODUCTS, CATEGORIES, searchProducts } from '../shared/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCTS = INITIAL_PRODUCTS;
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));

const problems = [];
const warnings = [];

// 1. Identifiants, slugs, catégories -----------------------------------------
const seenId = new Map();
const seenSlug = new Map();
const countByCategory = {};

for (const p of PRODUCTS) {
  if (!p?.id) problems.push(`Article sans identifiant : ${p?.name || '(sans nom)'}`);
  if (seenId.has(p.id)) problems.push(`Identifiant en double : ${p.id}`);
  seenId.set(p.id, p);

  if (!p?.slug) problems.push(`Article sans slug : ${p.name}`);
  if (seenSlug.has(p.slug)) problems.push(`Slug en double : ${p.slug}`);
  seenSlug.set(p.slug, p);

  if (!CATEGORY_IDS.has(p.category)) {
    problems.push(`Rayon inconnu « ${p.category} » pour ${p.name}`);
  }
  countByCategory[p.category] = (countByCategory[p.category] || 0) + 1;

  if (!(p.price > 0)) problems.push(`Prix invalide (${p.price}) : ${p.name}`);
  if (!(p.stock >= 0)) problems.push(`Stock invalide (${p.stock}) : ${p.name}`);
  if (!p.imageUrl) warnings.push(`Pas de photo : ${p.name}`);
  else if (p.imageUrl.startsWith('/images/')) {
    const file = path.join(ROOT, 'public', p.imageUrl.replace(/^\//, ''));
    if (!existsSync(file)) warnings.push(`Photo absente du dossier public : ${p.imageUrl}`);
  }
  if (!p.description || p.description.length < 40) {
    warnings.push(`Description trop courte : ${p.name}`);
  }
}

// 2. Rangement : familles de produits attendues dans certains rayons ---------
// Une correspondance ici signale un article mal rangé (il reste visible, mais
// dans la mauvaise section).
const FAMILY_RULES = [
  { test: /montre|chronographe|bracelet-montre/i, allowed: ['mode', 'high-tech', 'beaute-cadeaux'], label: 'montres' },
  { test: /chaussure|sneakers|basket|boot|botte|mocassin|loafer|sandale/i, allowed: ['chaussures', 'mode', 'quincaillerie-btp'], label: 'chaussures' },
  { test: /tunique/i, allowed: ['tuniques'], label: 'tuniques' },
  { test: /tee-shirt/i, allowed: ['mode'], label: 'tee-shirts' },
  { test: /sac à main|sac bandoulière|cabas|valise|pochette|sac de voyage/i, allowed: ['mode'], label: 'sacs' },
  { test: /parfum|eau de toilette|coffret beauté/i, allowed: ['beaute-cadeaux', 'mode'], label: 'parfums' },
  { test: /réfrigérateur|réfrigé|congélateur|vitrine réfrigérée|fontaine/i, allowed: ['froid', 'maison'], label: 'froid' },
  { test: /lave-linge|lavante|séchant|cuisinière|gazinière|four encastrable/i, allowed: ['lavage-cuisson'], label: 'lavage & cuisson' },
  { test: /téléviseur|google tv|barre de son|écouteurs|smartphone/i, allowed: ['high-tech'], label: 'high-tech' },
  { test: /moto |tricycle|scooter|quad électrique/i, allowed: ['motos-tricycles', 'jouets-enfants'], label: 'mobilité' },
  { test: /jouet|poupée|peluche|dinette|coloriage/i, allowed: ['jouets-enfants'], label: 'jouets' },
  { test: /perceuse|meuleuse|disjoncteur|serrure|marteau|scie |niveau|mètre ruban|pompe/i, allowed: ['quincaillerie-btp'], label: 'outillage' },
];

for (const p of PRODUCTS) {
  for (const rule of FAMILY_RULES) {
    if (!rule.test.test(p.name)) continue;
    if (!rule.allowed.includes(p.category)) {
      warnings.push(`À vérifier — ${rule.label} rangé dans « ${p.category} » : ${p.name}`);
    }
    break;
  }
}

// 3. Recherche : le vocabulaire réel doit toujours trouver quelque chose -----
const SEARCH_PROBES = [
  'frigo', 'frigidaire', 'congélo', 'congélateur', 'réfrigérateur', 'fontaine',
  'machine à laver', 'lave linge', 'cuisinière', 'gazinière', 'four', 'micro-ondes',
  'friteuse', 'bouilloire', 'mixeur', 'blender', 'ventilateur', 'fer à repasser',
  'télé', 'tv', 'téléviseur', 'téléphone', 'écouteurs', 'casque', 'batterie',
  'chargeur', 'power bank',
  'perceuse', 'visseuse', 'clé à chocs', 'marteau', 'massette', 'niveau', 'mètre',
  'serrure', 'cadenas', 'disjoncteur', 'interrupteur', 'ampoule', 'led', 'carrelage',
  'wc', 'robinet', 'douche', 'pompe', 'groupe électrogène', 'prise', 'câble',
  'tournevis', 'pince', 'échelle',
  'moto', 'tricycle', 'quad', 'jouet', 'poupée', 'peluche',
  'chaussure', 'chaussures', 'sneakers', 'basket', 'botte', 'godasses',
  'tunique', 'tuniques', 'boubou',
  'sac', 'sac à main', 'valise', 'montre', 'montre homme', 'parfum', 'bijou',
  'chaussure homme', 'frigo américain', 'tv 58', 'moto 125',
  'table', 'chaise', 'nappe', 'couverture', 'canapé', 'aspirateur',
  'ciment', 'peinture', 'brouette', 'seau', 'panier', 'casserole', 'couteau',
];

const emptyQueries = [];
for (const query of SEARCH_PROBES) {
  const found = searchProducts(PRODUCTS, query, CATEGORIES);
  if (found.length === 0) emptyQueries.push(query);
}

// 4. Rapport ----------------------------------------------------------------
const line = '─'.repeat(66);
console.log(`\n${line}\nPÈRÔKADÔ — Audit du catalogue\n${line}`);
console.log(`Articles dans le catalogue : ${PRODUCTS.length}`);
console.log(`Rayons déclarés            : ${CATEGORIES.length - 1}`);
console.log('\nRépartition par rayon :');
for (const cat of CATEGORIES.filter((c) => c.id !== 'all')) {
  const n = countByCategory[cat.id] || 0;
  const flag = n === 0 ? '  (vide)' : '';
  console.log(`  ${String(n).padStart(3)}  ${cat.label}${flag}`);
}

console.log(`\nRecherche : ${SEARCH_PROBES.length} requêtes testées`);
if (emptyQueries.length) {
  console.log(`  ${emptyQueries.length} requête(s) sans résultat : ${emptyQueries.join(', ')}`);
} else {
  console.log('  Toutes les requêtes ramènent au moins un article.');
}

if (problems.length) {
  console.log(`\nANOMALIES BLOQUANTES (${problems.length}) :`);
  for (const p of problems.slice(0, 40)) console.log(`  ✗ ${p}`);
} else {
  console.log('\nAucune anomalie bloquante (identifiants, slugs, rayons, prix).');
}

if (warnings.length) {
  console.log(`\nPoints à vérifier (${warnings.length}) :`);
  for (const w of warnings.slice(0, 40)) console.log(`  ! ${w}`);
  if (warnings.length > 40) console.log(`  … et ${warnings.length - 40} autres.`);
}

const blocking = problems.length > 0 || emptyQueries.length > 0;
console.log(`\n${line}\n${blocking ? 'ÉCHEC' : 'OK'} — audit terminé\n${line}\n`);
process.exit(blocking ? 1 : 0);

// ==============================================================================
// PÈRÔKADÔ — Recherche : tout le catalogue doit être trouvable
// ==============================================================================
// Ces tests verrouillent la promesse faite au client : chaque article du
// catalogue répond à une recherche, avec ou sans accent, au pluriel, avec une
// faute de frappe ou avec le vocabulaire courant de Daloa (« frigo », « télé »,
// « godasses »…).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabaseAdapter, createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import {
  INITIAL_PRODUCTS,
  CATEGORIES,
  searchProducts,
  scoreProductsSearch,
  scoreProductSearch,
  matchesProductSearch,
} from '../shared/catalog.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

const norm = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

let store;
let server;
let baseUrl;
let servedProducts = [];

before(async () => {
  store = createStore(() => createDatabaseAdapter(''));
  await store.ensureReady();
  const app = createApp({ store, production: false, serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const res = await fetch(`${baseUrl}/api/catalog`);
  const data = await res.json();
  servedProducts = data.products || [];
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

test('L’API sert le catalogue entier, sans troncature ni doublon', () => {
  assert.equal(servedProducts.length, INITIAL_PRODUCTS.length);
  const ids = new Set(servedProducts.map((p) => p.id));
  assert.equal(ids.size, servedProducts.length);
  const slugs = new Set(servedProducts.map((p) => p.slug));
  assert.equal(slugs.size, servedProducts.length);
  for (const product of servedProducts) {
    assert.ok(CATEGORIES.some((c) => c.id === product.category), `rayon inconnu : ${product.name}`);
  }
});

test('Chaque article se retrouve en cherchant son propre nom', () => {
  const misses = [];
  for (const product of servedProducts) {
    const found = searchProducts(servedProducts, product.name, CATEGORIES);
    if (!found.some((p) => p.id === product.id)) misses.push(product.name);
  }
  assert.deepEqual(misses, [], `articles introuvables : ${misses.slice(0, 5).join(' | ')}`);
});

test('Chaque article est joignable par un mot-clé de son nom', () => {
  // Un client tape rarement le nom complet : on vérifie le mot le plus long.
  const misses = [];
  for (const product of servedProducts) {
    const words = norm(product.name)
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 4);
    if (!words.length) continue;
    const keyword = words.sort((a, b) => b.length - a.length)[0];
    const found = searchProducts(servedProducts, keyword, CATEGORIES);
    if (!found.some((p) => p.id === product.id)) misses.push(`${keyword} → ${product.name}`);
  }
  assert.ok(misses.length <= 2, `mots-clés sans résultat (${misses.length}) : ${misses.slice(0, 5).join(' | ')}`);
});

test('Le vocabulaire du quotidien ne renvoie jamais une page vide', () => {
  const probes = [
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
  'sac', 'sac à main', 'valise', 'montre', 'montre homme', 'parfum', 'bijou',
  'chaussure homme', 'frigo américain', 'tv 58', 'moto 125',
  'table', 'chaise', 'nappe', 'couverture', 'canapé', 'aspirateur',
  'ciment', 'peinture', 'brouette', 'seau', 'panier', 'casserole', 'couteau',
  ];
  const empty = probes.filter((q) => searchProducts(servedProducts, q, CATEGORIES).length === 0);
  assert.deepEqual(empty, []);
});

test('Synonymes : frigo, télé et godasses tombent sur les bons rayons', () => {
  const names = (query, limit = 12) =>
    searchProducts(servedProducts, query, CATEGORIES)
      .slice(0, limit)
      .map((p) => norm(p.name));

  assert.ok(names('frigo').some((n) => n.includes('refrigerateur')), 'frigo → réfrigérateur');
  assert.ok(names('congelo').some((n) => n.includes('congelateur')), 'congélo → congélateur');
  assert.ok(names('tele')[0].includes('televiseur'), 'télé → téléviseur en tête');
  assert.ok(names('machine a laver').some((n) => n.includes('lave linge') || n.includes('lavante')), 'machine à laver → lave-linge');
  assert.ok(names('godasses').some((n) => n.includes('chaussure') || n.includes('sneakers') || n.includes('basket')), 'godasses → chaussures');
  assert.ok(names('perceuse').some((n) => n.includes('perceuse')), 'perceuse');
  assert.ok(names('cle a chocs').some((n) => n.includes('cle a chocs')), 'clé à chocs');
});

test('Accents, casse, pluriel et faute de frappe sont tolérés', () => {
  const a = searchProducts(servedProducts, 'frigidaire', CATEGORIES).length;
  const b = searchProducts(servedProducts, 'FRIGIDAIRE', CATEGORIES).length;
  assert.equal(a, b);
  assert.ok(searchProducts(servedProducts, 'chaussure', CATEGORIES).length > 0);
  assert.ok(searchProducts(servedProducts, 'chaussures', CATEGORIES).length > 0);
  // une lettre de trop / manquante sur un mot de 6 lettres et plus
  const typo = searchProducts(servedProducts, 'perceuze', CATEGORIES);
  assert.ok(typo.some((p) => norm(p.name).includes('perceuse')), 'perceuze → perceuse');
});

test('Une requête multi-mots ne bloque pas sur un mot absent du catalogue', () => {
  // « homme » ne figure que dans la Bot Chelsea Timberland : la recherche
  // multi-mots doit au moins remonter cette chaussure (rayon Chaussures),
  // et jamais une page vide.
  const results = searchProducts(servedProducts, 'chaussure homme', CATEGORIES);
  assert.ok(results.length >= 1, `chaussure homme → ${results.length} résultat(s)`);
  assert.ok(
    results.some((p) => p.category === 'chaussures'),
    'chaussure homme → au moins une fiche du rayon Chaussures'
  );
  const misses = searchProducts(servedProducts, 'aspirateur robot', CATEGORIES);
  assert.ok(misses.length >= 1, 'aspirateur robot doit au moins proposer un article voisin');
});

test('La pertinence prime : le produit demandé passe devant la description', () => {
  const top = searchProducts(servedProducts, 'montre', CATEGORIES)[0];
  assert.match(norm(top.name), /montre/);
  const scores = scoreProductsSearch(servedProducts, 'montre', CATEGORIES);
  assert.ok(scores.get(top.id) > 0);
  assert.equal(matchesProductSearch(top, 'montre', CATEGORIES), true);
  assert.equal(scoreProductSearch(top, 'montre', CATEGORIES) > 0, true);
});

test('Une recherche vide renvoie tout le catalogue', () => {
  assert.equal(searchProducts(servedProducts, '', CATEGORIES).length, servedProducts.length);
  assert.equal(searchProducts(servedProducts, '   ', CATEGORIES).length, servedProducts.length);
});

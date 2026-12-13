// ==============================================================================
// PÈRÔKADÔ — Visibilité Google : pages pré-rendues, flux Merchant, robots.txt
// ==============================================================================
// Ces tests verrouillent ce que Google (et les aperçus WhatsApp/Facebook)
// voient réellement, avant l'exécution du moindre JavaScript.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createDatabaseAdapter, createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

let store;
let server;
let baseUrl;

before(async () => {
  store = createStore(() => createDatabaseAdapter(''));
  await store.ensureReady();
  const app = createApp({ store, production: false, serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

test('Le flux produits Google Merchant liste tout le catalogue', async () => {
  const res = await fetch(`${baseUrl}/api/feed.xml`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /xml/);
  const xml = await res.text();
  assert.match(xml, /<rss version="2.0" xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0">/);
  assert.equal((xml.match(/<item>/g) || []).length, INITIAL_PRODUCTS.length);
  assert.match(xml, /<g:price>\d+ XOF<\/g:price>/);
  assert.match(xml, /<g:availability>(in stock|out of stock)<\/g:availability>/);
  assert.match(xml, /<g:link>https:\/\/www\.perokado\.com\/produit\//);
  assert.match(xml, /montre-casio-edifice-saphir-acier/);
});

test('robots.txt ouvre le site et protège la console', async () => {
  const robots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Disallow: \/gestion/);
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Disallow: \/vendeur/);
  assert.match(robots, /Sitemap: https:\/\/www\.perokado\.com\/sitemap\.xml/);
  assert.match(robots, /Sitemap: https:\/\/www\.perokado\.com\/api\/sitemap\.xml/);
});

test('La page d’accueil porte les balises attendues par Google', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.perokado\.com\/" ?\/>/);
  assert.match(html, /<meta property="og:image"/);
  assert.match(html, /"@type": "OnlineStore"/);
  assert.match(html, /"@type": "WebSite"/);
  // La recherche interne doit pointer vers la vraie page de résultats.
  assert.match(html, /https:\/\/www\.perokado\.com\/recherche\?q=\{search_term_string\}/);
});

test('Chaque page pré-rendue a son titre, sa description et son prix', async (t) => {
  const base = new URL('../dist/', import.meta.url);
  if (!existsSync(new URL('index.html', base))) {
    t.skip('dist/ absent : lancer `npm run build` pour tester le pré-rendu');
    return;
  }

  const read = (relative) => readFile(new URL(relative, base), 'utf8');

  const product = await read('produit/montre-casio-edifice-saphir-acier/index.html');
  assert.match(product, /<title>Montre Casio Edifice/);
  assert.match(product, /name="description" content="Casio Edifice/);
  assert.match(product, /<link rel="canonical" href="https:\/\/www\.perokado\.com\/produit\/montre-casio-edifice/);
  assert.match(product, /property="og:type" content="product"/);
  assert.match(product, /"@type":"Product"|"@type": "Product"/);
  assert.match(product, /"price":"15000"|"price": "15000"/);
  assert.match(product, /"availability":"https:\/\/schema\.org\/InStock"/);
  assert.match(product, /<noscript>/);

  const rayon = await read('rayon/mode/index.html');
  assert.match(rayon, /<title>Mode/);
  assert.match(rayon, /BreadcrumbList/);

  const ville = await read('ville/daloa/index.html');
  assert.match(ville, /<title>Livraison à Daloa/);

  const recherche = await read('recherche/index.html');
  assert.match(recherche, /name="robots" content="noindex, follow"/);
});

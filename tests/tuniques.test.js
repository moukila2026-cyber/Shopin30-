// =============================================================================
// PÈRÔKADÔ — Section « TUNIQUES » (37 fiches, 10 000 F / 2XL-3XL 12 000 F, stock 20)
// et rayon « Chaussures » regroupant baskets, Big Shoes et bottes de sécurité.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { TUNIQUES_PRODUCTS } from '../shared/tuniques.js';
import { INITIAL_PRODUCTS, CATEGORIES } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

test('Tuniques : section réservée, prix par taille, stock et photos', () => {
  assert.equal(TUNIQUES_PRODUCTS.length, 37);
  const rayon = CATEGORIES.find((c) => c.id === 'tuniques');
  assert.ok(rayon, 'rayon tuniques absent de CATEGORIES');
  assert.equal(rayon.shortLabel, 'Tuniques');
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.id)).size, INITIAL_PRODUCTS.length);
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.slug)).size, INITIAL_PRODUCTS.length);
  assert.equal(new Set(TUNIQUES_PRODUCTS.map((p) => p.imageUrl)).size, 37, 'une photo par fiche');
  for (const p of TUNIQUES_PRODUCTS) {
    assert.ok(INITIAL_PRODUCTS.includes(p), `${p.id} absent du catalogue`);
    assert.equal(p.category, 'tuniques', p.id);
    assert.equal(p.price, 10000, p.id);
    assert.equal(p.stock, 20, p.id);
    assert.match(p.description, /2XL et 3XL : 12 000 F/, p.id);
    assert.match(p.description, /M, L et XL : 10 000 F/, p.id);
    assert.ok(p.specs.some((s) => /2XL et 3XL : 12 000 F/.test(s)), p.id);
    assert.ok(p.imageUrl.startsWith('/images/tuniques/'), p.id);
    assert.ok(existsSync(`public${p.imageUrl}`), `photo absente : ${p.imageUrl}`);
  }
});

test('Tuniques : insertion en base avec prix 10 000 et stock 20', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const { rows } = await adapter.query(
      'SELECT id, price, stock, image_url, category FROM products WHERE category = $1',
      ['tuniques']
    );
    assert.equal(rows.length, 37);
    for (const row of rows) {
      assert.equal(Number(row.price), 10000, row.id);
      assert.equal(Number(row.stock), 20, row.id);
      assert.ok(existsSync(`public${row.image_url}`), row.image_url);
    }
  } finally {
    await store.close();
  }
});

test('Chaussures : rayon dédié, aucun article chaussure dans Mode ou Quincaillerie', () => {
  const rayon = CATEGORIES.find((c) => c.id === 'chaussures');
  assert.ok(rayon, 'rayon chaussures absent de CATEGORIES');
  assert.match(rayon.label, /Chaussures/);
  const chaussures = INITIAL_PRODUCTS.filter((p) => p.category === 'chaussures');
  assert.equal(chaussures.length, 102);
  // Aucun nom de chaussure/sneaker/basket ne doit rester rangé ailleurs
  // (hors le rayon chaussures lui-même).
  const motif = /big shoes|timberland|\bVans\b|new balance|\bPuma\b|numéris|sneakers|baskets|chaussures|bottes de sécurité/i;
  const malRangees = INITIAL_PRODUCTS.filter(
    (p) => p.category !== 'chaussures' && motif.test(p.name)
  );
  assert.deepEqual(malRangees.map((p) => p.id), []);
  // Les 4 chaussures de sécurité EMTOP ont quitté la quincaillerie.
  for (const id of [
    'btp-chaussure-securite-emtop-esbs71sb45',
    'btp-emtop-bottes-securite-44-erbtls1p44',
    'btp-emtop-chaussure-securite-kaki-44-esbs32sb44',
    'btp-emtop-bottes-securite-45-erbtls1p45',
  ]) {
    const p = INITIAL_PRODUCTS.find((x) => x.id === id);
    assert.ok(p, `fiche absente : ${id}`);
    assert.equal(p.category, 'chaussures', id);
  }
  // Les jouets restent dans leur rayon, sans croisement avec les chaussures.
  const jouets = INITIAL_PRODUCTS.filter((p) => p.category === 'jouets-enfants');
  assert.equal(jouets.length, 20);
  assert.ok(jouets.every((p) => !chaussures.some((c) => c.id === p.id)));
});

test('Chaussures : migration one-shot présente et base seedée dans le bon rayon', async () => {
  const source = readFileSync('server/store.js', 'utf8');
  assert.match(source, /catalog_chaussures_regroup_v1/);
  assert.match(source, /SET category = 'chaussures'/);
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const { rows } = await adapter.query(
      'SELECT id, category FROM products WHERE category = $1',
      ['chaussures']
    );
    assert.equal(rows.length, 102);
    const { rows: marqueurs } = await adapter.query(
      "SELECT key FROM store_settings WHERE key = 'catalog_chaussures_regroup_v1'"
    );
    assert.equal(marqueurs.length, 1);
  } finally {
    await store.close();
  }
});

test('Tuniques et Chaussures : rayons et fiches présents dans le sitemap', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  assert.match(sitemap, /<loc>https:\/\/www\.perokado\.com\/rayon\/tuniques<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/www\.perokado\.com\/rayon\/chaussures<\/loc>/);
  for (const p of TUNIQUES_PRODUCTS) {
    assert.ok(
      sitemap.includes(`<loc>https://www.perokado.com/produit/${p.slug}</loc>`),
      `slug absent du sitemap : ${p.slug}`
    );
  }
});

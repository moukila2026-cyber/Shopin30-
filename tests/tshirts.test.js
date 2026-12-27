// =============================================================================
// PÈRÔKADÔ — Tee-shirts unis sans marque et sans logo (rayon Mode)
// Grille du propriétaire : 1 pièce = 2 000 F, lot de 12 = 19 000 F,
// en gros dès 50 pièces = 1 700 F la pièce. Tailles S, M, L, XL, 2XL.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { TSHIRTS_PRODUCTS } from '../shared/tshirts.js';
import { INITIAL_PRODUCTS, searchProducts } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

test('Tee-shirts unis : grille de prix, tailles et photos', () => {
  assert.equal(TSHIRTS_PRODUCTS.length, 3);
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.id)).size, INITIAL_PRODUCTS.length);
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.slug)).size, INITIAL_PRODUCTS.length);

  const [unite, lot12, gros] = TSHIRTS_PRODUCTS;
  assert.equal(unite.price, 2000, 'prix à l’unité');
  assert.equal(lot12.price, 19000, 'lot de 12');
  assert.equal(lot12.compareAtPrice, 24000, '12 × 2 000 F');
  assert.equal(gros.price, 85000, 'lot en gros de 50 pièces');
  assert.equal(gros.price / 50, 1700, 'prix unitaire en gros dès 50 pièces');

  for (const p of TSHIRTS_PRODUCTS) {
    assert.ok(INITIAL_PRODUCTS.includes(p), `${p.id} absent du catalogue`);
    assert.equal(p.category, 'mode', p.id);
    assert.match(p.name, /tee-shirt/i, p.id);
    assert.match(p.description, /sans marque/i, p.id);
    assert.match(p.description, /sans logo/i, p.id);
    assert.match(p.description, /S, M, L, XL et 2XL/, p.id);
    assert.match(p.description, /en note à la commande/i, p.id);
    assert.ok(p.specs.some((s) => /2 000 F/.test(s)), `${p.id} : prix unité dans les specs`);
    assert.ok(p.specs.some((s) => /19 000 F/.test(s)), `${p.id} : lot de 12 dans les specs`);
    assert.ok(p.specs.some((s) => /1 700 F/.test(s)), `${p.id} : gros dans les specs`);
    assert.ok(existsSync(`public${p.imageUrl}`), `photo absente : ${p.imageUrl}`);
  }
});

test('Tee-shirts unis : retrouvables par la recherche', () => {
  for (const requete of ['tshirt', 't-shirt', 'tee shirt', 'tee-shirts unis']) {
    const resultats = searchProducts(INITIAL_PRODUCTS, requete);
    assert.ok(
      resultats.some((p) => p.id === 'tshirt-uni-sans-marque-sans-logo'),
      `${requete} → tee-shirt uni introuvable`
    );
  }
});

test('Tee-shirts unis : insertion en base avec les bons prix', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const { rows } = await adapter.query(
      'SELECT id, price, category, image_url FROM products WHERE id = ANY($1::text[])',
      [TSHIRTS_PRODUCTS.map((p) => p.id)]
    );
    assert.equal(rows.length, 3);
    const parId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(Number(parId['tshirt-uni-sans-marque-sans-logo'].price), 2000);
    assert.equal(Number(parId['tshirt-uni-lot-12'].price), 19000);
    assert.equal(Number(parId['tshirt-uni-gros-50pcs'].price), 85000);
    for (const row of rows) {
      assert.equal(row.category, 'mode', row.id);
      assert.ok(existsSync(`public${row.image_url}`), row.image_url);
    }
  } finally {
    await store.close();
  }
});

test('Tee-shirts unis : fiches présentes dans le sitemap', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  for (const p of TSHIRTS_PRODUCTS) {
    assert.ok(
      sitemap.includes(`<loc>https://www.perokado.com/produit/${p.slug}</loc>`),
      `slug absent du sitemap : ${p.slug}`
    );
  }
});

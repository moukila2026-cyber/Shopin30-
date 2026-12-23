// =============================================================================
// PÈRÔKADÔ — Section « Maillots » : 12 maillots, prix 12 000 F, stock 5
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAILLOTS_PRODUCTS, MAILLOTS_GALLERIES } from '../shared/maillots.js';
import { INITIAL_PRODUCTS, CATEGORIES } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

test('Maillots : section réservée, prix, stock et photos', () => {
  assert.equal(MAILLOTS_PRODUCTS.length, 12);
  const rayon = CATEGORIES.find((c) => c.id === 'maillots');
  assert.ok(rayon, 'rayon maillots absent de CATEGORIES');
  assert.equal(rayon.label, 'Maillots');
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.id)).size, INITIAL_PRODUCTS.length);
  assert.equal(new Set(INITIAL_PRODUCTS.map((p) => p.slug)).size, INITIAL_PRODUCTS.length);
  for (const p of MAILLOTS_PRODUCTS) {
    assert.ok(INITIAL_PRODUCTS.includes(p), `${p.id} absent du catalogue`);
    assert.equal(p.category, 'maillots');
    assert.equal(p.price, 12000, p.id);
    assert.equal(p.stock, 5, p.id);
    assert.equal(p.badge, 'Quantité limitée', p.id);
    assert.match(p.shortDescription, /100 % original/i, p.id);
    assert.match(p.description, /quantité limitée/i, p.id);
    assert.ok(existsSync(`public${p.imageUrl}`), `photo absente : ${p.imageUrl}`);
    const gallery = MAILLOTS_GALLERIES[p.id];
    if (gallery) {
      assert.equal(gallery.original, p.imageUrl, p.id);
      for (const image of [gallery.original, ...gallery.images, ...gallery.extraImages]) {
        assert.ok(existsSync(`public${image}`), `galerie absente : ${image}`);
      }
    }
  }
  // Les 4 paires de photos de doublon sont rattachées en galerie complémentaire
  assert.equal(Object.keys(MAILLOTS_GALLERIES).length, 4);
  for (const id of Object.keys(MAILLOTS_GALLERIES)) {
    assert.ok(MAILLOTS_PRODUCTS.some((p) => p.id === id), `galerie orpheline : ${id}`);
  }
});

test('Maillots : insertion en base avec prix 12 000 et stock 5', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const { rows } = await adapter.query(
      'SELECT id, price, stock, image_url, category FROM products WHERE category = $1',
      ['maillots']
    );
    assert.equal(rows.length, 12);
    for (const row of rows) {
      assert.equal(Number(row.price), 12000, row.id);
      assert.equal(Number(row.stock), 5, row.id);
      assert.ok(existsSync(`public${row.image_url}`), row.image_url);
    }
  } finally {
    await store.close();
  }
});

test('Maillots : rayon et fiches présents dans le sitemap', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  assert.match(sitemap, /<loc>https:\/\/www\.perokado\.com\/rayon\/maillots<\/loc>/);
  for (const p of MAILLOTS_PRODUCTS) {
    assert.ok(
      sitemap.includes(`<loc>https://www.perokado.com/produit/${p.slug}</loc>`),
      `slug absent du sitemap : ${p.slug}`
    );
  }
});

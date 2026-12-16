import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ARRIVAGE_DECEMBRE_2026_PRODUCTS, ARRIVAGE_DECEMBRE_2026_GALLERIES } from '../shared/arrivageDecembre2026.js';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

const prices = [30000, 23000, 17000, 60000, 60000, 17000, 30000, 25000, 20000, 20000];

test('Arrivage : prix, photos et identifiants uniques dans le catalogue', () => {
  assert.deepEqual(ARRIVAGE_DECEMBRE_2026_PRODUCTS.map(p => p.price), prices);
  assert.equal(ARRIVAGE_DECEMBRE_2026_PRODUCTS.find(p => p.id === 'arrivage-1612-numeris').compareAtPrice, 35000);
  assert.equal(new Set(INITIAL_PRODUCTS.map(p => p.id)).size, INITIAL_PRODUCTS.length);
  assert.equal(new Set(INITIAL_PRODUCTS.map(p => p.slug)).size, INITIAL_PRODUCTS.length);
  for (const p of ARRIVAGE_DECEMBRE_2026_PRODUCTS) {
    assert.ok(INITIAL_PRODUCTS.includes(p));
    assert.equal(p.stock, 7);
    assert.ok(existsSync(`public${p.imageUrl}`), p.imageUrl);
    const gallery = ARRIVAGE_DECEMBRE_2026_GALLERIES[p.id];
    if (!gallery) continue;
    assert.equal(gallery.original, p.imageUrl);
    for (const image of [gallery.original, ...gallery.images, ...gallery.extraImages]) {
      assert.ok(existsSync(`public${image}`), image);
    }
  }
});

test('Arrivage : les produits sont insérés dans une base initialisée', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const { rows } = await adapter.query('SELECT id, price, image_url, stock FROM products WHERE id LIKE $1', ['arrivage-1612-%']);
    assert.equal(rows.length, prices.length);
    for (const p of ARRIVAGE_DECEMBRE_2026_PRODUCTS) {
      const row = rows.find(r => r.id === p.id);
      assert.equal(Number(row.price), p.price);
      assert.equal(Number(row.stock), 7);
      assert.equal(row.image_url, p.imageUrl);
    }
  } finally {
    await store.close();
  }
});

test('La correction du prix existant préserve les champs modifiés par le commerçant', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    await adapter.query("DELETE FROM store_settings WHERE key = 'catalog_arrivage_1612_coloris_prix_v2'");
    await adapter.query("UPDATE products SET price = 65000, name = 'Nom personnalisé' WHERE id = 'arrivage-1612-patek-philippe'");
    const nextStore = createStore(adapter);
    await nextStore.ensureReady();
    const { rows } = await adapter.query("SELECT price, name FROM products WHERE id = 'arrivage-1612-patek-philippe'");
    assert.equal(Number(rows[0].price), 60000);
    assert.equal(rows[0].name, 'Nom personnalisé');
    await adapter.query("UPDATE products SET price = 62000 WHERE id = 'arrivage-1612-patek-philippe'");
    const thirdStore = createStore(adapter);
    await thirdStore.ensureReady();
    const unchanged = await adapter.query("SELECT price FROM products WHERE id = 'arrivage-1612-patek-philippe'");
    assert.equal(Number(unchanged.rows[0].price), 62000);
  } finally {
    await store.close();
  }
});


test('Le stock de sept concerne seulement les dix fiches et ne se réapplique pas', async () => {
  const db = await createDatabaseAdapter('');
  const first = createStore(db);
  try {
    await first.ensureReady();
    const ids = ARRIVAGE_DECEMBRE_2026_PRODUCTS.map(p => p.id);
    await db.query("DELETE FROM store_settings WHERE key = 'catalog_arrivage_1612_stock_7_v1'");
    await db.query('UPDATE products SET stock = 1 WHERE id = ANY($1::text[])', [ids]);
    await db.query("UPDATE products SET stock = 13 WHERE id = 'smartphone-nova-x12'");
    const second = createStore(db);
    await second.ensureReady();
    const result = await db.query('SELECT id, stock FROM products WHERE id = ANY($1::text[])', [ids]);
    assert.equal(result.rows.length, 10);
    assert.ok(result.rows.every(row => Number(row.stock) === 7));
    const other = await db.query("SELECT stock FROM products WHERE id = 'smartphone-nova-x12'");
    assert.equal(Number(other.rows[0].stock), 13);
    await db.query("UPDATE products SET stock = 5 WHERE id = 'arrivage-1612-numeris'");
    const third = createStore(db);
    await third.ensureReady();
    const after = await db.query("SELECT stock FROM products WHERE id = 'arrivage-1612-numeris'");
    assert.equal(Number(after.rows[0].stock), 5);
  } finally {
    await first.close();
  }
});

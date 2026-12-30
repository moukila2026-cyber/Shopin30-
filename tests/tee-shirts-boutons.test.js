// =============================================================================
// PÈRÔKADÔ — Tee-shirts à boutons (col henley) : 2 fiches — unité 1 700 F
// (commande minimum de 5 pièces pour la livraison, contrôlé côté serveur)
// et lot de 50 pièces à 75 000 F (1 500 F la pièce, payé en ligne).
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  TEE_SHIRTS_BOUTONS_PRODUCTS,
  TEE_SHIRTS_BOUTONS_GALLERIES,
  TEE_SHIRTS_BOUTONS_COLORIS,
  MIN_ORDER_QUANTITIES,
} from '../shared/teeShirtsBoutons.js';
import { PRODUCT_GALLERIES } from '../shared/productGalleries.js';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

const byId = (id) => TEE_SHIRTS_BOUTONS_PRODUCTS.find((p) => p.id === id);

test('Tee-shirts à boutons : unité à 1 700 F, minimum 5 pièces affiché', () => {
  assert.equal(TEE_SHIRTS_BOUTONS_PRODUCTS.length, 2);
  const p = byId('tee-shirt-a-boutons');
  assert.ok(p, 'fiche unité absente');
  assert.ok(INITIAL_PRODUCTS.includes(p), 'fiche absente du catalogue');
  assert.equal(p.slug, 'tee-shirt-a-boutons');
  assert.equal(p.category, 'mode');
  assert.equal(p.price, 1700);
  // Stock provisoire (voir l'en-tête du fichier source) : à confirmer dans /admin.
  assert.equal(p.stock, 100);
  assert.equal(MIN_ORDER_QUANTITIES[p.id], 5);
  // La fiche lot n'est pas soumise au minimum en pièces : quantité 1 = 50 pièces.
  assert.equal(MIN_ORDER_QUANTITIES['tee-shirt-a-boutons-lot-50'], undefined);

  assert.match(p.shortDescription, /1 700 F la pièce/);
  assert.match(p.shortDescription, /minimum de 5 pièces/);
  assert.match(p.description, /1 700 F CFA la pièce/);
  assert.match(p.description, /Commande minimum de 5 tee-shirts pour la livraison/);
  assert.match(p.description, /quantité inférieure à 5 pièces est refusée/);
  assert.ok(p.specs.some((s) => /Commande minimum : 5 pièces/.test(s)), p.id);
  assert.match(p.description, /[Pp]récisez la taille et le coloris/);
  // La patte à boutons est la caractéristique du modèle.
  assert.match(p.description, /patte boutonnée \(2 boutons\)/);
  // Le lot de 50 est annoncé sur la fiche unité.
  assert.match(p.description, /lot de 50 pièces au tarif dégressif \(75 000 F, soit 1 500 F la pièce/);
});

test('Tee-shirts à boutons : lot de 50 à 75 000 F payable en ligne', () => {
  const lot = byId('tee-shirt-a-boutons-lot-50');
  assert.ok(lot, 'fiche lot de 50 absente');
  assert.ok(INITIAL_PRODUCTS.includes(lot), 'fiche lot absente du catalogue');
  assert.equal(lot.slug, 'tee-shirt-a-boutons-lot-50');
  assert.equal(lot.category, 'mode');
  assert.equal(lot.price, 75000);
  assert.equal(lot.price, 50 * 1500);
  assert.equal(lot.stock, 2, 'stock exprimé en lots de 50');
  assert.match(lot.shortDescription, /50 pièces à 1 500 F la pièce \(75 000 F le lot\)/);
  assert.match(lot.description, /75 000 F CFA\) est celui du lot complet/);
  assert.match(lot.description, /payable directement en ligne/);
  assert.match(lot.description, /quantité 1 = 50 tee-shirts/);
  assert.ok(lot.specs.some((s) => /Quantité 1 = 1 lot de 50 tee-shirts/.test(s)));
  assert.ok(lot.specs.some((s) => /10 000 F économisés/.test(s)));
});

test('Tee-shirts à boutons : galerie des 6 coloris sur les deux fiches', () => {
  assert.equal(TEE_SHIRTS_BOUTONS_COLORIS.length, 6);
  for (const p of TEE_SHIRTS_BOUTONS_PRODUCTS) {
    assert.ok(existsSync(`public${p.imageUrl}`), `${p.id} : photo principale absente`);
    assert.equal(p.imageUrl, `/images/products/${TEE_SHIRTS_BOUTONS_COLORIS[0].file}`, p.id);
    const gallery = TEE_SHIRTS_BOUTONS_GALLERIES[p.id];
    assert.ok(gallery, `galerie absente : ${p.id}`);
    assert.equal(gallery.original, p.imageUrl, p.id);
    assert.equal(gallery.primaryOriginal, true, p.id);
    const vues = [gallery.original, ...gallery.images, ...gallery.extraImages];
    assert.equal(vues.length, 6, `${p.id} : les 6 coloris dans la galerie`);
    assert.equal(new Set(vues).size, 6, `${p.id} : aucun coloris en double`);
    for (const image of vues) {
      assert.ok(existsSync(`public${image}`), `photo de galerie absente : ${image}`);
      assert.ok(!image.includes('stack'), 'pas de pile à boutons dans la galerie');
      assert.ok(!image.includes('uni-'), `pas de photo du lot col rond ici : ${image}`);
    }
    assert.deepEqual(PRODUCT_GALLERIES[p.id], gallery, p.id);
    for (const c of TEE_SHIRTS_BOUTONS_COLORIS) {
      assert.ok(p.description.includes(c.label), `${p.id} : coloris absent (${c.label})`);
      assert.ok(p.specs.join(' ').includes(c.label), `${p.id} : coloris absent des specs (${c.label})`);
    }
  }
});

test('Tee-shirts à boutons : minimum de 5 pièces contrôlé à la commande', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();

    const attendus = [
      ['tee-shirt-a-boutons', 1700, 100],
      ['tee-shirt-a-boutons-lot-50', 75000, 2],
    ];
    for (const [id, prix, stock] of attendus) {
      const { rows } = await adapter.query(
        'SELECT id, price, stock, image_url, category FROM products WHERE id = $1',
        [id]
      );
      assert.equal(rows.length, 1, id);
      assert.equal(Number(rows[0].price), prix, id);
      assert.equal(Number(rows[0].stock), stock, id);
      assert.equal(rows[0].category, 'mode', id);
      assert.ok(existsSync(`public${rows[0].image_url}`), rows[0].image_url);
    }

    const settings = await store.getSettings();
    const base = {
      customerName: 'Client Tee-shirts Boutons',
      customerPhone: '0708091011',
      cityZoneId: settings.deliveryZones[0].id,
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
    };

    // 4 pièces à l'unité : refusées par le serveur (minimum non atteint).
    await assert.rejects(
      () => store.placeOrder({
        ...base,
        requestId: 'req_tee_boutons_min_001',
        items: [{ productId: 'tee-shirt-a-boutons', quantity: 4 }],
      }),
      (error) => error.code === 'MIN_ORDER_QUANTITY_NOT_MET',
      'une commande de 4 pièces doit être refusée'
    );

    // Le stock n'a pas été touché par la commande refusée.
    const apresRefus = await adapter.query(
      'SELECT stock FROM products WHERE id = $1',
      ['tee-shirt-a-boutons']
    );
    assert.equal(Number(apresRefus.rows[0].stock), 100);

    // 5 pièces à l'unité : acceptées, au prix exact de 5 × 1 700 F = 8 500 F.
    const ok = await store.placeOrder({
      ...base,
      requestId: 'req_tee_boutons_min_002',
      items: [{ productId: 'tee-shirt-a-boutons', quantity: 5 }],
    });
    assert.equal(ok.order.subtotal, 8500);
    assert.equal(ok.order.items[0].lineTotal, 8500);
    assert.equal(ok.order.items[0].unitPrice, 1700);

    // Le lot de 50 se paie en ligne exactement 75 000 F (quantité 1).
    const lot = await store.placeOrder({
      ...base,
      requestId: 'req_tee_boutons_lot50_001',
      items: [{ productId: 'tee-shirt-a-boutons-lot-50', quantity: 1 }],
    });
    assert.equal(lot.order.subtotal, 75000);
    assert.equal(lot.order.items[0].lineTotal, 75000);
    assert.equal(lot.order.items[0].unitPrice, 75000);

    const apresVente = await adapter.query(
      'SELECT stock FROM products WHERE id = $1',
      ['tee-shirt-a-boutons']
    );
    assert.equal(Number(apresVente.rows[0].stock), 95);
  } finally {
    await store.close();
  }
});

test('Tee-shirts à boutons : fiches au sitemap et minimum dans l’interface', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  for (const p of TEE_SHIRTS_BOUTONS_PRODUCTS) {
    assert.ok(
      sitemap.includes(`<loc>https://www.perokado.com/produit/${p.slug}</loc>`),
      `slug absent du sitemap : ${p.slug}`
    );
  }
  // L'interface démarre au minimum et le panier rappelle la règle.
  const card = readFileSync('src/components/ProductCard.jsx', 'utf8');
  assert.match(card, /MIN_ORDER_QUANTITIES/);
  assert.match(card, /Commande minimum/);
  const drawer = readFileSync('src/components/CartDrawer.jsx', 'utf8');
  assert.match(drawer, /MIN_ORDER_QUANTITIES/);
  assert.match(drawer, /Commande minimum de/);
});

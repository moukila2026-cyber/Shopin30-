// =============================================================================
// PÈRÔKADÔ — Tee-shirts à boutons (col henley) : 1 fiche, 6 coloris,
// 1 700 F la pièce, commande minimum de 5 pièces pour la livraison —
// minimum refusé côté serveur sous 5 pièces, accepté à 5 pièces.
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

test('Tee-shirts à boutons : fiche, prix 1 700 F, minimum 5 pièces affiché', () => {
  assert.equal(TEE_SHIRTS_BOUTONS_PRODUCTS.length, 1);
  const [p] = TEE_SHIRTS_BOUTONS_PRODUCTS;
  assert.ok(INITIAL_PRODUCTS.includes(p), 'fiche absente du catalogue');
  assert.equal(p.id, 'tee-shirt-a-boutons');
  assert.equal(p.slug, 'tee-shirt-a-boutons');
  assert.equal(p.category, 'mode');
  assert.equal(p.price, 1700);
  // Stock provisoire (voir l'en-tête du fichier source) : à confirmer dans /admin.
  assert.equal(p.stock, 100);
  assert.equal(MIN_ORDER_QUANTITIES[p.id], 5);

  assert.match(p.shortDescription, /1 700 F la pièce/);
  assert.match(p.shortDescription, /minimum de 5 pièces/);
  assert.match(p.description, /1 700 F CFA la pièce/);
  assert.match(p.description, /Commande minimum de 5 tee-shirts pour la livraison/);
  assert.match(p.description, /quantité inférieure à 5 pièces est refusée/);
  assert.ok(p.specs.some((s) => /Commande minimum : 5 pièces/.test(s)), p.id);
  assert.match(p.description, /[Pp]récisez la taille et le coloris/);
  // La patte à boutons est la caractéristique du modèle.
  assert.match(p.description, /patte boutonnée \(2 boutons\)/);
});

test('Tee-shirts à boutons : galerie des 6 coloris, photos studio présentes', () => {
  const [p] = TEE_SHIRTS_BOUTONS_PRODUCTS;
  assert.equal(TEE_SHIRTS_BOUTONS_COLORIS.length, 6);
  assert.ok(existsSync(`public${p.imageUrl}`), `photo principale absente : ${p.imageUrl}`);
  assert.equal(p.imageUrl, `/images/products/${TEE_SHIRTS_BOUTONS_COLORIS[0].file}`);

  const gallery = TEE_SHIRTS_BOUTONS_GALLERIES[p.id];
  assert.ok(gallery, 'galerie absente');
  assert.equal(gallery.original, p.imageUrl);
  assert.equal(gallery.primaryOriginal, true);
  const vues = [gallery.original, ...gallery.images, ...gallery.extraImages];
  assert.equal(vues.length, 6, 'les 6 coloris doivent être dans la galerie');
  assert.equal(new Set(vues).size, 6, 'aucun coloris en double');
  for (const image of vues) {
    assert.ok(existsSync(`public${image}`), `photo de galerie absente : ${image}`);
    assert.ok(!image.includes('stack'), 'pas de pile à boutons dans la galerie');
    assert.ok(!image.includes('uni-'), `pas de photo du lot col rond ici : ${image}`);
  }
  assert.deepEqual(PRODUCT_GALLERIES[p.id], gallery);

  for (const c of TEE_SHIRTS_BOUTONS_COLORIS) {
    assert.ok(p.description.includes(c.label), `coloris absent de la description : ${c.label}`);
    assert.ok(p.specs.join(' ').includes(c.label), `coloris absent des specs : ${c.label}`);
  }
});

test('Tee-shirts à boutons : minimum de 5 pièces contrôlé à la commande', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();

    const { rows } = await adapter.query(
      'SELECT id, price, stock, image_url, category FROM products WHERE id = $1',
      ['tee-shirt-a-boutons']
    );
    assert.equal(rows.length, 1);
    assert.equal(Number(rows[0].price), 1700);
    assert.equal(rows[0].category, 'mode');
    assert.ok(existsSync(`public${rows[0].image_url}`), rows[0].image_url);

    const settings = await store.getSettings();
    const base = {
      customerName: 'Client Tee-shirts Boutons',
      customerPhone: '0708091011',
      cityZoneId: settings.deliveryZones[0].id,
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
    };

    // 4 pièces : refusées par le serveur (minimum de livraison non atteint).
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

    // 5 pièces : acceptées, au prix exact de 5 × 1 700 F = 8 500 F.
    const ok = await store.placeOrder({
      ...base,
      requestId: 'req_tee_boutons_min_002',
      items: [{ productId: 'tee-shirt-a-boutons', quantity: 5 }],
    });
    assert.equal(ok.order.subtotal, 8500);
    assert.equal(ok.order.items[0].lineTotal, 8500);
    assert.equal(ok.order.items[0].unitPrice, 1700);

    const apresVente = await adapter.query(
      'SELECT stock FROM products WHERE id = $1',
      ['tee-shirt-a-boutons']
    );
    assert.equal(Number(apresVente.rows[0].stock), 95);
  } finally {
    await store.close();
  }
});

test('Tee-shirts à boutons : fiche présente dans le sitemap et minimum dans l’interface', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  assert.ok(
    sitemap.includes('<loc>https://www.perokado.com/produit/tee-shirt-a-boutons</loc>'),
    'slug absent du sitemap'
  );
  // L'interface démarre au minimum et le panier rappelle la règle.
  const card = readFileSync('src/components/ProductCard.jsx', 'utf8');
  assert.match(card, /MIN_ORDER_QUANTITIES/);
  assert.match(card, /Commande minimum/);
  const drawer = readFileSync('src/components/CartDrawer.jsx', 'utf8');
  assert.match(drawer, /MIN_ORDER_QUANTITIES/);
  assert.match(drawer, /Commande minimum de/);
});

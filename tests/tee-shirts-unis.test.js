// =============================================================================
// PÈRÔKADÔ — Tee-shirts unis col rond : 3 fiches payables en ligne au prix
// exact — unité 2 000 F la pièce (stock 100 confirmé), douzaine 19 000 F,
// lot de 50 à 1 500 F la pièce (75 000 F). Tailles S, M, L, XL, 2XL.
// Le tee-shirt à boutons (photo de pile) est exclu de ce lot : il est vendu
// sur sa propre fiche (voir tee-shirts-boutons.test.js).
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  TEE_SHIRTS_UNIS_PRODUCTS,
  TEE_SHIRTS_UNIS_GALLERIES,
  TEE_SHIRTS_UNIS_COLORIS,
} from '../shared/teeShirtsUnis.js';
import { PRODUCT_GALLERIES } from '../shared/productGalleries.js';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';
import { createDatabaseAdapter, createStore } from '../server/store.js';

const byId = (id) => TEE_SHIRTS_UNIS_PRODUCTS.find((p) => p.id === id);

test('Tee-shirts unis : unité, douzaine et lot de 50 — prix exacts en ligne', () => {
  assert.equal(TEE_SHIRTS_UNIS_PRODUCTS.length, 3);
  const unite = byId('tee-shirt-uni-col-rond');
  const douzaine = byId('tee-shirt-uni-col-rond-douzaine');
  const lot50 = byId('tee-shirt-uni-col-rond-lot-50');
  assert.ok(unite && douzaine && lot50, 'les trois fiches doivent exister');

  for (const p of TEE_SHIRTS_UNIS_PRODUCTS) {
    assert.ok(INITIAL_PRODUCTS.includes(p), `${p.id} absent du catalogue`);
    assert.equal(p.category, 'mode', p.id);
    assert.ok(existsSync(`public${p.imageUrl}`), `photo absente : ${p.imageUrl}`);
    // Tailles S, M, L, XL, 2XL affichées partout où le client les voit.
    assert.match(p.description, /S, M, L, XL et 2XL/, p.id);
    assert.ok(p.specs.some((s) => /Tailles S, M, L, XL, 2XL/.test(s)), p.id);
  }

  // Unité : 2 000 F la pièce, stock 100 confirmé par le propriétaire.
  assert.equal(unite.price, 2000);
  assert.equal(unite.stock, 100);
  assert.match(unite.description, /2 000 F CFA la pièce/);
  assert.match(unite.description, /douzaine \(12 pièces\) » à 19 000 F/);
  assert.match(unite.description, /lot de 50 pièces » à 1 500 F la pièce \(75 000 F le lot\)/);

  // Douzaine : le prix de la fiche EST le prix des 12 pièces, payable en ligne.
  assert.equal(douzaine.price, 19000);
  assert.equal(douzaine.stock, 8, 'stock exprimé en douzaines');
  assert.match(douzaine.description, /19 000 F CFA\) est celui de la douzaine complète/);
  assert.match(douzaine.description, /payable directement en ligne/);
  assert.ok(douzaine.specs.some((s) => /Quantité 1 = 1 douzaine \(12 tee-shirts\)/.test(s)));
  assert.ok(douzaine.specs.some((s) => /5 000 F économisés/.test(s)));

  // Cinquantaine : 50 × 1 500 F = 75 000 F pour le lot complet.
  assert.equal(lot50.price, 75000);
  assert.equal(lot50.price, 50 * 1500);
  assert.ok(lot50.specs.some((s) => /25 000 F économisés/.test(s)));
  assert.equal(lot50.stock, 2, 'stock exprimé en lots de 50');
  assert.match(lot50.description, /50 pièces à 1 500 F la pièce/);
  assert.match(lot50.description, /payable directement en ligne/);
  assert.ok(lot50.specs.some((s) => /Quantité 1 = 1 lot de 50 tee-shirts/.test(s)));

  // Le client doit pouvoir indiquer taille et coloris (panachage) à la commande.
  for (const p of [unite, douzaine, lot50]) {
    assert.match(p.description, /précisez/, p.id);
  }
});

test('Tee-shirts unis : galerie des 8 coloris sur chaque fiche', () => {
  assert.equal(TEE_SHIRTS_UNIS_COLORIS.length, 8);
  for (const p of TEE_SHIRTS_UNIS_PRODUCTS) {
    assert.equal(p.imageUrl, `/images/products/${TEE_SHIRTS_UNIS_COLORIS[0].file}`, p.id);
    const gallery = TEE_SHIRTS_UNIS_GALLERIES[p.id];
    assert.ok(gallery, `galerie absente : ${p.id}`);
    assert.equal(gallery.original, p.imageUrl, p.id);
    assert.equal(gallery.primaryOriginal, true, p.id);
    const vues = [gallery.original, ...gallery.images, ...gallery.extraImages];
    assert.equal(vues.length, 8, `${p.id} : les 8 coloris dans la galerie`);
    assert.equal(new Set(vues).size, 8, `${p.id} : aucun coloris en double`);
    for (const image of vues) {
      assert.ok(existsSync(`public${image}`), `photo de galerie absente : ${image}`);
      assert.ok(!image.includes('boutons'), `pas de photo à boutons ici : ${image}`);
    }
    assert.deepEqual(PRODUCT_GALLERIES[p.id], gallery, p.id);
    for (const c of TEE_SHIRTS_UNIS_COLORIS) {
      assert.ok(p.description.includes(c.label), `${p.id} : coloris absent (${c.label})`);
    }
  }
});

test('Tee-shirts unis : le modèle à boutons est supprimé de ce lot', () => {
  const pile = 'public/images/products/tee-shirts-unis-stack-couleurs-studio.jpg';
  assert.equal(existsSync(pile), false, 'la pile à boutons doit être supprimée');
  const catalogue = TEE_SHIRTS_UNIS_PRODUCTS.flatMap((p) => [
    p.imageUrl,
    ...TEE_SHIRTS_UNIS_GALLERIES[p.id].images,
    ...TEE_SHIRTS_UNIS_GALLERIES[p.id].extraImages,
  ]).join(' ');
  assert.ok(!catalogue.includes('stack'), 'aucune référence à la pile à boutons');
  assert.ok(!catalogue.includes('boutons'), 'aucune photo à boutons dans les unis');
});

test('Tee-shirts unis : insertion en base et commandes aux prix exacts', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    const attendus = [
      ['tee-shirt-uni-col-rond', 2000, 100],
      ['tee-shirt-uni-col-rond-douzaine', 19000, 8],
      ['tee-shirt-uni-col-rond-lot-50', 75000, 2],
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
    const zoneId = settings.deliveryZones[0].id;
    const commande = (requestId, productId, quantity) => store.placeOrder({
      requestId,
      customerName: 'Client Tee-shirts Unis',
      customerPhone: '0708091011',
      cityZoneId: zoneId,
      neighborhood: 'Lobia',
      deliverySlot: 'matin',
      paymentMethod: 'orange',
      items: [{ productId, quantity }],
    });

    // La douzaine se paie en ligne exactement 19 000 F (quantité 1 = 12 pièces).
    const d = await commande('req_tee_uni_douzaine_001', 'tee-shirt-uni-col-rond-douzaine', 1);
    assert.equal(d.order.subtotal, 19000);
    assert.equal(d.order.items[0].lineTotal, 19000);
    assert.equal(d.order.items[0].unitPrice, 19000);

    // La cinquantaine se paie en ligne exactement 75 000 F (50 × 1 500 F).
    const l = await commande('req_tee_uni_lot50_001', 'tee-shirt-uni-col-rond-lot-50', 1);
    assert.equal(l.order.subtotal, 75000);
    assert.equal(l.order.items[0].lineTotal, 75000);

    // L'unité reste vendue 2 000 F la pièce.
    const u = await commande('req_tee_uni_unite_001', 'tee-shirt-uni-col-rond', 3);
    assert.equal(u.order.subtotal, 6000);
    assert.equal(u.order.items[0].lineTotal, 6000);
  } finally {
    await store.close();
  }
});

test('Tee-shirts unis : migration du lot de 50 déjà en ligne (85 000 F → 75 000 F)', async () => {
  const adapter = await createDatabaseAdapter('');
  const store = createStore(adapter);
  try {
    await store.ensureReady();
    // Simule la fiche déjà publiée en ligne à l'ancien tarif, avec l'ancien
    // texte, et un texte modifié dans /admin sur la fiche unité.
    const ancienneDescription =
      'Lot de 50 tee-shirts unis à col rond et manches courtes, présentés en photo studio sur fond blanc, en 8 coloris : Bleu ciel, Rose pâle, Marron terracotta, Pêche, Orange vif, Blanc cassé, Gris taupe, Vert bouteille. ' +
      'Le prix de cette fiche (85 000 F CFA) est celui du lot complet : 50 pièces à 1 700 F la pièce, payable directement en ligne — quantité 1 = 50 tee-shirts. ' +
      'Tailles S, M, L, XL et 2XL, coloris au choix : les tailles et coloris peuvent être panachés dans le lot, précisez-les en note à la commande. ' +
      'Pour acheter à l’unité (2 000 F la pièce) ou par douzaine (19 000 F les 12 pièces), utilisez les fiches « Tee-shirt uni — col rond, manches courtes (S à 2XL) » et « Tee-shirt uni — douzaine (12 pièces) ».';
    await adapter.query(
      `UPDATE products SET price = 85000, description = $1 WHERE id = 'tee-shirt-uni-col-rond-lot-50'`,
      [ancienneDescription]
    );
    await adapter.query(
      `UPDATE products SET description = 'Description modifiée dans /admin' WHERE id = 'tee-shirt-uni-col-rond'`
    );
    await adapter.query(
      `DELETE FROM store_settings WHERE key = 'catalog_tee_uni_lot50_75000_v1'`
    );

    // Nouveau démarrage : la migration ponctuelle doit corriger le lot de 50
    // sans écraser le texte modifié dans /admin sur la fiche unité.
    const store2 = createStore(adapter);
    await store2.ensureReady();
    const { rows } = await adapter.query(
      'SELECT price, description FROM products WHERE id = $1',
      ['tee-shirt-uni-col-rond-lot-50']
    );
    assert.equal(Number(rows[0].price), 75000);
    assert.match(rows[0].description, /75 000 F CFA/);
    assert.doesNotMatch(rows[0].description, /85 000 F/);
    const unite = await adapter.query(
      'SELECT description FROM products WHERE id = $1',
      ['tee-shirt-uni-col-rond']
    );
    assert.equal(unite.rows[0].description, 'Description modifiée dans /admin');
    // Pas de store2.close() : les deux stores partagent le même adaptateur,
    // fermé une seule fois dans le finally ci-dessous.
  } finally {
    await store.close();
  }
});

test('Tee-shirts unis : les trois fiches sont présentes dans le sitemap', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  for (const p of TEE_SHIRTS_UNIS_PRODUCTS) {
    assert.ok(
      sitemap.includes(`<loc>https://www.perokado.com/produit/${p.slug}</loc>`),
      `slug absent du sitemap : ${p.slug}`
    );
  }
});

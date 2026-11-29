// ==============================================================================
// PÈRÔKADÔ — Les trois vues d'un article (3 coloris) et le compte Wave unique
//
// Couvre :
//   1. l'analyseur de noms de fichiers de l'outil d'intégration par lot
//      (`scripts/importer-vues-produits.mjs`) — un identifiant d'article contient
//      des tirets simples, la lecture doit donc rester sans ambiguïté ;
//   2. la route dédiée aux libellés de coloris : elle ne doit pas exiger de
//      renvoyer toute la fiche, et doit publier le libellé immédiatement ;
//   3. le numéro Wave d'encaissement unique, confirmé par le propriétaire le
//      29/11/2026 : toutes les transactions du site y passent.
// ==============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabaseAdapter, createStore } from '../server/store.js';
import { createApp } from '../server/app.js';
import { BRAND } from '../shared/catalog.js';
import { parserNomFichier } from '../scripts/importer-vues-produits.mjs';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WAVE_WEBHOOK_SECRET = 'whsec_test_wave_secret_2026';

let store;
let server;
let baseUrl;
let adminToken;
let productId;

before(async () => {
  store = createStore(() => createDatabaseAdapter(''));
  await store.ensureReady();
  const app = createApp({ store, production: false, serveStatic: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200, 'Connexion administrateur requise');
  adminToken = login.data.token;

  const catalogue = await reqJson('/api/catalog');
  assert.equal(catalogue.status, 200);
  productId = catalogue.data.products.find((p) => !p.vendorId).id;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

async function reqJson(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text.slice(0, 300);
  }
  return { status: res.status, data };
}

// ---------------------------------------------------------------------------
test('V1. Noms de fichiers de l’outil d’intégration par lot', () => {
  // Les identifiants d'articles contiennent des tirets simples : seul un
  // séparateur explicite (--, _ ou espace) marque la vue.
  assert.deepEqual(
    parserNomFichier('smart-cuisiniere-gaz-5-feux-inox--1.jpg'),
    {
      id: 'smart-cuisiniere-gaz-5-feux-inox',
      slot: 1,
      label: '',
      mime: 'image/jpeg',
      ext: '.jpg',
    },
    'l’identifiant garde ses tirets simples'
  );
  assert.deepEqual(
    parserNomFichier('smart-cuisiniere-gaz-5-feux-inox--2--Rouge.jpg').label,
    'Rouge',
    'le libellé de coloris est lu'
  );
  assert.equal(parserNomFichier('tv-55-pouces-3--1.png').id, 'tv-55-pouces-3');
  assert.equal(parserNomFichier('tv-55-pouces-3--1.png').mime, 'image/png');
  assert.equal(parserNomFichier('sac-cuir_2.webp').slot, 2, 'séparateur underscore');
  assert.equal(parserNomFichier('sac-cuir 3.jpeg').slot, 3, 'séparateur espace');
  assert.equal(parserNomFichier('sac--2--Bleu nuit.jpeg').label, 'Bleu nuit');

  // Refus explicites : mieux vaut un fichier ignoré et signalé qu'une vue
  // téléversée sur le mauvais article.
  assert.equal(parserNomFichier('sac-a-main-cuir-3.jpg'), null, 'tiret simple ambigu : refusé');
  assert.equal(parserNomFichier('photo.jpg'), null, 'aucun numéro de vue : refusé');
  assert.equal(parserNomFichier('sac--9--Rouge.jpg'), null, 'vue 9 inexistante : refusée');
  assert.equal(parserNomFichier('sac--1.gif'), null, 'format non accepté par le serveur : refusé');
});

// ---------------------------------------------------------------------------
test('V2. Libellés des trois vues : route dédiée, sans renvoyer la fiche', async () => {
  const avant = await reqJson('/api/catalog');
  const ficheAvant = avant.data.products.find((p) => p.id === productId);

  const res = await reqJson(`/api/admin/products/${productId}/photo-labels`, {
    method: 'PATCH',
    token: adminToken,
    body: { photoLabels: ['Rouge', 'Bleu nuit', 'Inox'] },
  });
  assert.equal(res.status, 200, `Refus inattendu : ${JSON.stringify(res.data)}`);
  assert.deepEqual(res.data.product.photoLabels, ['Rouge', 'Bleu nuit', 'Inox']);

  // Le libellé est publié aussitôt : le catalogue est en no-store.
  const apres = await reqJson('/api/catalog');
  const ficheApres = apres.data.products.find((p) => p.id === productId);
  assert.deepEqual(ficheApres.photoLabels, ['Rouge', 'Bleu nuit', 'Inox'], 'publié sur la boutique');

  // Rien d'autre ne doit bouger : la route ne touche qu'aux libellés.
  assert.equal(ficheApres.price, ficheAvant.price, 'le prix n’est pas modifié');
  assert.equal(ficheApres.stock, ficheAvant.stock, 'le stock n’est pas modifié');
  assert.equal(ficheApres.name, ficheAvant.name, 'le nom n’est pas modifié');

  // Garde-fous
  const sansJeton = await reqJson(`/api/admin/products/${productId}/photo-labels`, {
    method: 'PATCH',
    body: { photoLabels: ['Rouge'] },
  });
  assert.ok([401, 403].includes(sansJeton.status), `sans jeton admin : HTTP ${sansJeton.status}`);

  const introuvable = await reqJson(`/api/admin/products/article-inexistant/photo-labels`, {
    method: 'PATCH',
    token: adminToken,
    body: { photoLabels: ['Rouge'] },
  });
  assert.equal(introuvable.status, 404, 'article inexistant');

  const tropLong = await reqJson(`/api/admin/products/${productId}/photo-labels`, {
    method: 'PATCH',
    token: adminToken,
    body: { photoLabels: ['R'.repeat(80)] },
  });
  assert.equal(tropLong.status, 400, 'libellé de plus de 40 caractères refusé');
  assert.equal(
    tropLong.data?.code,
    'VALIDATION_ERROR',
    `code d’erreur : ${JSON.stringify(tropLong.data)}`
  );

  const sansTableau = await reqJson(`/api/admin/products/${productId}/photo-labels`, {
    method: 'PATCH',
    token: adminToken,
    body: {},
  });
  assert.equal(sansTableau.status, 400, 'le tableau de libellés est obligatoire');

  // Une liste vide efface les trois libellés (les photos restent en place).
  const vide = await reqJson(`/api/admin/products/${productId}/photo-labels`, {
    method: 'PATCH',
    token: adminToken,
    body: { photoLabels: [] },
  });
  assert.equal(vide.status, 200);
  assert.deepEqual(vide.data.product.photoLabels, ['', '', '']);
});

// ---------------------------------------------------------------------------
test('V3. Numéro Wave d’encaissement unique : +225 05 46 69 74 78', async () => {
  // Toutes les transactions du site — articles maison et articles partenaires —
  // passent par ce seul numéro, confirmé par le propriétaire le 29/11/2026. Les
  // numéros Wave sont normalisés en chiffres à l'enregistrement : la comparaison
  // porte sur les chiffres, jamais sur la mise en forme.
  // Les numéros Wave sont comparés sur leurs chiffres, l'indicatif +225 pouvant
  // être présent ou absent : c'est le même compte.
  const chiffresLocaux = (v) => {
    const d = String(v).replace(/\D/g, '');
    return d.startsWith('225') ? d.slice(3) : d;
  };
  assert.equal(
    chiffresLocaux(BRAND.defaultWavePhone),
    '0546697478',
    'la valeur par défaut du code ne doit pas dériver'
  );

  const catalogue = await reqJson('/api/catalog');
  const reglages = catalogue.data.settings || {};
  assert.equal(
    chiffresLocaux(reglages.wavePhone),
    '0546697478',
    'le compte d’encaissement servi à la boutique doit rester le numéro confirmé'
  );

  // Un seul moyen de paiement : Wave Côte d'Ivoire.
  assert.equal(catalogue.data.paymentMethods.length, 1);
  assert.equal(catalogue.data.paymentMethods[0].id, 'wave');
});

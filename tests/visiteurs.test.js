// =============================================================================
// PÈRÔKADÔ — Journal des visites (console admin → onglet « Visiteurs »)
// -----------------------------------------------------------------------------
// Couvre :
//   1. la balise de visite : une page consultée = une ligne avec l'IP ;
//   2. la résolution du téléphone depuis la session client (jamais envoyé par
//      le navigateur) et l'anonymat des visiteurs non connectés ;
//   3. la lecture réservée à l'administrateur (401 sinon) + les cartes de
//      synthèse ;
//   4. l'invalidation des chemins malformés (aucune écriture) ;
//   5. l'effacement du téléphone à la suppression du compte (les IP restent,
//      aucune ligne n'est détruite) ;
//   6. la rétention 90 jours (purge) ;
//   7. les marqueurs d'interface (onglet, beacon, mentions confidentialité).
// =============================================================================
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { createDatabaseAdapter, createStore } from '../server/store.js';
import './helpers/jeko-test-setup.js';
import { createApp } from '../server/app.js';

process.env.ADMIN_PASSWORD = 'TestAdminStrongPassword!2026';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

let store;
let adapter;
let server;
let baseUrl;

const PASSWORD = 'phrase-secrete-daloa-2026';

function uniquePhone() {
  return `07${crypto.randomBytes(4).readUInt32BE(0).toString().padStart(8, '0').slice(0, 8)}`;
}

async function startApp() {
  const localAdapter = await createDatabaseAdapter('');
  const localStore = createStore(() => localAdapter);
  await localStore.ensureReady();
  const app = createApp({
    store: localStore,
    production: false,
    serveStatic: false,
    googleTokenVerifier: async () => {
      throw new Error('Google non utilisé dans ces tests');
    },
  });
  const localServer = http.createServer(app);
  await new Promise((resolve) => localServer.listen(0, '127.0.0.1', resolve));
  const { port } = localServer.address();
  return {
    store: localStore,
    adapter: localAdapter,
    server: localServer,
    baseUrl: `http://127.0.0.1:${port}`,
  };
}

async function reqJson(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

async function track(path, cookie) {
  return reqJson('/api/visitors/track', { method: 'POST', body: { path }, cookie });
}

before(async () => {
  const started = await startApp();
  store = started.store;
  adapter = started.adapter;
  server = started.server;
  baseUrl = started.baseUrl;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (store) await store.close();
});

// -----------------------------------------------------------------------------
// 1. Visiteur anonyme : IP enregistrée, aucun téléphone
// -----------------------------------------------------------------------------
test('V1. Balise de visite anonyme : IP serveur, page, aucun téléphone', async () => {
  const res = await track('/');
  assert.equal(res.status, 204, 'la balise répond 204 sans bloquer la page');

  const events = await store.listVisitorEvents({ limit: 50 });
  const anon = events.find((e) => e.path === '/');
  assert.ok(anon, 'la visite doit être journalisée');
  assert.equal(anon.ip, '127.0.0.1', 'l’IP est relevée côté serveur (trust proxy)');
  assert.equal(anon.phone, '', 'un visiteur anonyme n’a aucun téléphone');
  assert.equal(anon.customerId, null);
  assert.ok(anon.userAgent !== undefined, 'l’agent utilisateur est stocké (même vide)');
  assert.ok(anon.createdAt, 'la date de visite est présente');
});

// -----------------------------------------------------------------------------
// 2. Chemins malformés : 400 et aucune écriture
// -----------------------------------------------------------------------------
test('V2. Chemin invalide : 400 et aucune ligne ajoutée au journal', async () => {
  const beforeCount = (await store.listVisitorEvents({ limit: 500 })).length;

  const withoutSlash = await track('javascript:alert(1)');
  assert.equal(withoutSlash.status, 400);

  const controlCharPath = `/page${String.fromCharCode(7)}bad`;
  const withControl = await track(controlCharPath);
  assert.equal(withControl.status, 400);

  const missing = await track('');
  assert.equal(missing.status, 400);

  const afterCount = (await store.listVisitorEvents({ limit: 500 })).length;
  assert.equal(afterCount, beforeCount, 'aucune écriture pour un chemin invalide');
});

// -----------------------------------------------------------------------------
// 3. Client connecté : téléphone résolu depuis la session serveur
// -----------------------------------------------------------------------------
test('V3. Visiteur connecté : le téléphone vient de la session, pas du client', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      lastName: 'Konan',
      firstName: 'Awa',
      phone,
      city: 'Daloa',
      neighborhood: 'Lobia',
      password: PASSWORD,
      passwordConfirm: PASSWORD,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const cookie = created.headers.get('set-cookie') || '';
  assert.ok(cookie, 'cookie de session client attendu');

  const res = await track('/ville/daloa', cookie);
  assert.equal(res.status, 204);

  const events = await store.listVisitorEvents({ limit: 100 });
  const connected = events.find((e) => e.path === '/ville/daloa' && e.phone === phone);
  assert.ok(connected, 'la visite du client connecté porte son téléphone');
  assert.ok(connected.customerId !== null, 'la ligne est rattachée au compte client');
});

// -----------------------------------------------------------------------------
// 4. Lecture admin : 401 sans session, 200 + synthèse pour l'administrateur
// -----------------------------------------------------------------------------
test('V4. Journal admin : réservé à l’administrateur, IP + téléphone + cartes', async () => {
  const anonymous = await reqJson('/api/admin/visitors');
  assert.equal(anonymous.status, 401, 'lecture interdite sans session admin');

  const login = await reqJson('/api/admin/login', {
    method: 'POST',
    body: { credential: process.env.ADMIN_PASSWORD },
  });
  assert.equal(login.status, 200, JSON.stringify(login.data));
  const adminCookie = login.headers.get('set-cookie') || '';

  const view = await reqJson('/api/admin/visitors', { cookie: adminCookie });
  assert.equal(view.status, 200);
  assert.ok(Array.isArray(view.data.events), 'liste des visites attendue');
  assert.ok(view.data.events.length >= 2, 'au moins les visites des tests précédents');
  const first = view.data.events[0];
  for (const field of ['id', 'ip', 'phone', 'path', 'userAgent', 'createdAt']) {
    assert.ok(field in first, `champ ${field} attendu dans chaque ligne`);
  }
  assert.ok(
    view.data.events.some((e) => e.phone !== ''),
    'le téléphone des clients connectés est visible'
  );
  const stats = view.data.stats || {};
  for (const field of ['total', 'today', 'uniqueIpsToday', 'connectedToday']) {
    assert.equal(typeof stats[field], 'number', `stat ${field} numérique attendue`);
  }
  assert.ok(stats.total >= 1, 'au moins une visite journalisée');
  assert.ok(stats.connectedToday >= 1, 'au moins un client connecté aujourd’hui');
});

// -----------------------------------------------------------------------------
// 5. Suppression de compte : téléphone effacé, IP/historique conservés
// -----------------------------------------------------------------------------
test('V5. Suppression de compte : le téléphone du journal est effacé', async () => {
  const phone = uniquePhone();
  const created = await reqJson('/api/auth/register', {
    method: 'POST',
    body: {
      lastName: 'Traoré',
      firstName: 'Fatou',
      phone,
      city: 'Daloa',
      neighborhood: 'Lobia',
      password: PASSWORD,
      passwordConfirm: PASSWORD,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const cookie = created.headers.get('set-cookie') || '';

  const uniquePath = '/suppression-journal';
  const tracked = await track(uniquePath, cookie);
  assert.equal(tracked.status, 204);

  const deleted = await reqJson('/api/customer/account', {
    method: 'DELETE',
    cookie,
    body: { password: PASSWORD },
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));

  const events = await store.listVisitorEvents({ limit: 500 });
  const row = events.find((e) => e.path === uniquePath);
  assert.ok(row, 'la ligne de visite reste au journal (aucune destruction)');
  assert.equal(row.phone, '', 'le téléphone est effacé avec le compte');
  assert.equal(row.customerId, null, 'le lien vers le compte supprimé est rompu');
  assert.ok(row.ip, 'l’IP historique est conservée');
});

// -----------------------------------------------------------------------------
// 6. Rétention : purge des visites de plus de 90 jours
// -----------------------------------------------------------------------------
test('V6. Rétention : purge des visites antérieures à 90 jours', async () => {
  await store.recordVisitorEvent({ ip: '198.51.100.7', path: '/tres-ancienne' });
  await adapter.query(
    `UPDATE visitor_events SET created_at = NOW() - INTERVAL '100 days' WHERE path = '/tres-ancienne'`
  );
  const purged = await store.pruneVisitorEvents({ retentionDays: 90 });
  assert.ok(purged >= 1, 'une ligne ancienne doit être purgée');

  const events = await store.listVisitorEvents({ limit: 500 });
  assert.ok(
    !events.some((e) => e.path === '/tres-ancienne'),
    'la visite purgée n’apparaît plus'
  );
  assert.ok(events.some((e) => e.path === '/'), 'les visites récentes restent');
});

// -----------------------------------------------------------------------------
// 7. Garde-fous d'interface et transparence
// -----------------------------------------------------------------------------
test('V7. Interface : onglet Visiteurs, beacon boutique et mention confidentialité', async () => {
  const [adminSrc, appSrc, routerSrc, privacy, schemaSrc] = await Promise.all([
    readFile('src/admin/AdminApp.jsx', 'utf8'),
    readFile('src/App.jsx', 'utf8'),
    readFile('src/lib/router.js', 'utf8'),
    readFile('public/legal/confidentialite.html', 'utf8'),
    readFile('server/schema.js', 'utf8'),
  ]);

  assert.match(adminSrc, /\{ id: 'visitors', label: 'Visiteurs', icon: Globe/, 'onglet Visiteurs');
  assert.match(adminSrc, /\/api\/admin\/visitors/, 'l’onglet charge le journal admin');
  assert.match(adminSrc, /Filtrer par IP, téléphone ou page/, 'recherche IP/téléphone/page');
  assert.match(adminSrc, /Téléphone/, 'colonne téléphone présente');

  assert.match(appSrc, /\/api\/visitors\/track/, 'balise de visite envoyée par la boutique');
  assert.match(appSrc, /pkd:navigate/, 'navigation interne tracée');
  assert.ok(!/body: \{ path[^}]*phone/.test(appSrc), 'le téléphone n’est jamais envoyé par le client');

  assert.match(routerSrc, /pkd:navigate/, 'le routeur signale les navigations');

  assert.match(privacy, /journal des visites/i, 'politique de confidentialité mise à jour');
  assert.match(privacy, /conservées 90 jours/, 'rétention communiquée');
  assert.match(privacy, /perokado\.com@gmail\.com/, 'contact conservé (contrat de copie)');

  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS visitor_events/, 'table additive');
  assert.match(schemaSrc, /ON DELETE SET NULL/, 'suppression de compte non destructive');
  assert.ok(!/DROP TABLE|TRUNCATE/i.test(schemaSrc), 'aucune migration destructrice');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  computeDailySeries,
  computeStatusBreakdown,
  computeTopProducts,
  computeCategorySales,
  computePaymentBreakdown,
  computePhotoCoverage,
  computeVisitorHours,
} from '../src/admin/adminStats.js';

const now = new Date(2026, 11, 30, 12, 0, 0);
const orders = [
  {
    status: 'delivered',
    total: 10000,
    paymentMethod: 'orange_money',
    createdAt: new Date(2026, 11, 30, 9).toISOString(),
    items: [
      { productId: 'p1', name: 'Article A', quantity: 2, lineTotal: 6000 },
      { productId: 'p2', name: 'Article B', quantity: 1, lineTotal: 4000 },
    ],
  },
  {
    status: 'cancelled',
    total: 99999,
    paymentMethod: 'orange_money',
    createdAt: new Date(2026, 11, 30, 10).toISOString(),
    items: [{ productId: 'p1', name: 'Article A', quantity: 9, lineTotal: 99999 }],
  },
  {
    status: 'pending',
    total: 5000,
    paymentMethod: 'mtn_momo',
    createdAt: new Date(2026, 11, 29, 10).toISOString(),
    items: [{ productId: 'p1', name: 'Article A', quantity: 1, lineTotal: 5000 }],
  },
];
const products = [
  { id: 'p1', name: 'Article A', category: 'maison', stock: 3, imageUrl: '/a.jpg', galleryUrls: ['/b.jpg', '/c.jpg'] },
  { id: 'p2', name: 'Article B', category: 'mode', stock: 20, imageUrl: '/d.jpg', galleryUrls: [] },
];

test('série journalière : annulées comptées en commandes mais hors CA', () => {
  const daily = computeDailySeries(orders, 14, now);
  assert.equal(daily.length, 14);
  const today = daily[daily.length - 1];
  assert.equal(today.orders, 2);
  assert.equal(today.revenue, 10000);
  const yesterday = daily[daily.length - 2];
  assert.equal(yesterday.orders, 1);
  assert.equal(yesterday.revenue, 5000);
});

test('statuts, top produits et rayons excluent les annulées', () => {
  assert.deepEqual(
    computeStatusBreakdown(orders).map((r) => [r.id, r.value]),
    [['pending', 1], ['delivered', 1], ['cancelled', 1]],
  );
  const top = computeTopProducts(orders, products);
  assert.equal(top[0].label, 'Article A');
  assert.equal(top[0].quantity, 3); // 2 + 1, les 9 annulés sont exclus
  const byCat = computeCategorySales(orders, products, [
    { id: 'maison', shortLabel: 'Maison' },
    { id: 'mode', shortLabel: 'Mode' },
  ]);
  assert.equal(byCat[0].id, 'maison');
  assert.equal(byCat[0].value, 11000);
});

test('paiements, couverture photos et heures de visite', () => {
  assert.deepEqual(computePaymentBreakdown(orders), [
    { label: 'orange money', value: 1 },
    { label: 'mtn momo', value: 1 },
  ]);
  assert.deepEqual(computePhotoCoverage(products), [
    { label: 'Au moins 3 vues', value: 1, color: '#1F9D66' },
    { label: 'À compléter (< 3 vues)', value: 1, color: '#F59E0B' },
  ]);
  const hours = computeVisitorHours([
    { createdAt: new Date(2026, 11, 30, 9, 15).toISOString() },
    { createdAt: new Date(2026, 11, 30, 9, 45).toISOString() },
  ]);
  assert.equal(hours.length, 24);
  assert.equal(hours[9].value, 2);
});

test('intégration : l’admin affiche les diagrammes dans les sections appropriées', () => {
  assert.ok(existsSync(new URL('../src/admin/AdminCharts.jsx', import.meta.url)));
  const app = readFileSync(new URL('../src/admin/AdminApp.jsx', import.meta.url), 'utf8');
  for (const marker of ['StatsDashboard', 'OrdersInsights', 'ProductsInsights', 'VisitorsInsights']) {
    assert.ok(app.includes(marker), `AdminApp doit intégrer ${marker}`);
  }
  const charts = readFileSync(new URL('../src/admin/AdminCharts.jsx', import.meta.url), 'utf8');
  assert.ok(charts.includes('Chiffre d’affaires — 14 derniers jours'));
  assert.ok(charts.includes('Commandes par statut'));
  assert.ok(charts.includes('Top produits vendus'));
  assert.ok(charts.includes('Visites par heure'));
});

test('ordre des sections : Statistiques à l’ouverture, puis Commandes', () => {
  const app = readFileSync(new URL('../src/admin/AdminApp.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes("useState('stats')"), 'l’onglet par défaut doit être stats');
  const iStats = app.indexOf("id: 'stats'");
  const iOrders = app.indexOf("id: 'orders'");
  const iProducts = app.indexOf("id: 'products'");
  assert.ok(iStats > -1 && iOrders > iStats && iProducts > iOrders, 'ordre de navigation : stats → orders → products');
});

test('responsive mobile : navigation défilante, aucun débordement horizontal', () => {
  const app = readFileSync(new URL('../src/admin/AdminApp.jsx', import.meta.url), 'utf8');
  const charts = readFileSync(new URL('../src/admin/AdminCharts.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes('overflow-x-hidden'), 'garde anti-débordement sur la page admin');
  assert.ok(app.includes('overflow-x-auto') && app.includes('shrink-0'), 'onglets défilants sans écrasement');
  assert.ok(app.includes('[&::-webkit-scrollbar]:hidden'), 'barre de défilement des onglets masquée');
  for (const bad of ['w-[38%]', 'sm:w-44', 'w-24 sm:w-28']) {
    assert.ok(!charts.includes(bad), `largeur fixe interdite dans les diagrammes : ${bad}`);
  }
  assert.ok(charts.includes('grid-cols-1'), 'diagrammes en 1 colonne sur mobile');
  assert.ok(charts.includes('min-w-0'), 'contenus tronquables sans débordement');
});

// ==============================================================================
// Générateur de sitemap Pèrôkadô
// Usage : node scripts/generate-sitemap.mjs
// Écrit public/sitemap.xml : accueil, rayons, 286 fiches produit, pages villes.
// ==============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_PRODUCTS, CATEGORIES, DELIVERY_ZONES } from '../shared/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://www.perokado.com';
const today = new Date().toISOString().slice(0, 10);

const VILLES = [
  ['daloa', 'Livraison à Daloa'],
  ['issia', 'Livraison à Issia'],
  ['vavoua', 'Livraison à Vavoua'],
  ['zoukougbeu', 'Livraison à Zoukougbeu'],
  ['bouafle', 'Livraison à Bouaflé'],
  ['sinfra', 'Livraison à Sinfra'],
  ['gagnoa', 'Livraison à Gagnoa'],
  ['soubre', 'Livraison à Soubré'],
];

function url(loc, { changefreq = 'weekly', priority = '0.7', lastmod = today } = {}) {
  return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

const parts = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];

// Accueil
parts.push(url(SITE + '/', { changefreq: 'daily', priority: '1.0' }));

// Aide à la commande et au paiement Jèko.
parts.push(url(SITE + '/paiement.html', { changefreq: 'monthly', priority: '0.7' }));

// Guides d'achat (contenu éditorial relié depuis le pied de page) — énumérés
// automatiquement depuis public/guides pour ne jamais être oubliés ici.
const guides = fs
  .readdirSync(path.join(ROOT, 'public', 'guides'))
  .filter((file) => file.endsWith('.html'))
  .sort();
for (const file of guides) {
  parts.push(url(`${SITE}/guides/${file}`, { changefreq: 'monthly', priority: '0.7' }));
}

// Marketplace : vitrine publique des commerçants partenaires (indexable).
// L'Espace vendeur (/vendeur) et les pages /boutique/:slug restent volontairement
// hors sitemap : accès privé pour le premier, contenu dynamique pour les autres.
parts.push(url(SITE + '/marketplace', { changefreq: 'daily', priority: '0.9' }));

// Pages villes (SEO local : « livraison Daloa », « acheter à Issia »…)
for (const [slug] of VILLES) {
  parts.push(url(`${SITE}/ville/${slug}`, { changefreq: 'weekly', priority: '0.8' }));
}

// Rayons
for (const cat of CATEGORIES.filter((c) => c.id !== 'all')) {
  parts.push(url(`${SITE}/rayon/${cat.id}`, { changefreq: 'daily', priority: '0.8' }));
}

// Fiches produit (286)
for (const p of INITIAL_PRODUCTS) {
  parts.push(url(`${SITE}/produit/${encodeURIComponent(p.slug || p.id)}`, { priority: '0.6' }));
}

parts.push('</urlset>');

fs.writeFileSync(path.join(ROOT, 'public', 'sitemap.xml'), parts.join('\n') + '\n', 'utf8');

const total = 2 + guides.length + VILLES.length + (CATEGORIES.length - 1) + INITIAL_PRODUCTS.length;
console.log(`sitemap.xml écrit : ${total} URL (${INITIAL_PRODUCTS.length} produits, ${VILLES.length} villes, ${CATEGORIES.length - 1} rayons, ${guides.length} guides)`);

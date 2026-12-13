/**
 * PÈRÔKADÔ — Pré-rendu des pages pour Google, Bing, Facebook et WhatsApp
 *
 *   node scripts/prerender.mjs        (appelé automatiquement par `npm run build`)
 *
 * Le site est une application React : sans ce script, TOUTES les URL renvoient
 * la même page HTML, avec le titre et l'image de l'accueil. Google finit par
 * exécuter le JavaScript, mais WhatsApp, Facebook, Bing et les aperçus de liens
 * ne le font pas — une fiche produit partagée sur WhatsApp affichait donc le
 * logo Pèrôkadô au lieu de l'article et de son prix.
 *
 * Ce script écrit, pour chaque page, un vrai fichier HTML dans `dist/` :
 *   dist/produit/<slug>/index.html
 *   dist/rayon/<id>/index.html
 *   dist/ville/<slug>/index.html
 *   dist/marketplace/index.html
 *   dist/recherche/index.html   (noindex : une recherche ne s'indexe pas)
 *
 * Chaque fichier contient le bon <title>, la description, l'URL canonique,
 * les balises Open Graph (aperçu WhatsApp/Facebook), les données structurées
 * schema.org (prix, stock, fil d'Ariane) et un repli <noscript> lisible par
 * les robots qui n'exécutent pas JavaScript.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INITIAL_PRODUCTS, CATEGORIES, formatFcfa } from '../shared/catalog.js';
import {
  buildRouteMeta,
  buildProductSchema,
  buildBreadcrumbSchema,
  buildStoreItemListSchema,
} from '../src/lib/seo.js';
import { CITIES } from '../src/lib/router.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SITE_URL = 'https://www.perokado.com';

const products = INITIAL_PRODUCTS;
const categories = CATEGORIES.filter((c) => c.id !== 'all');

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const absolute = (url) =>
  String(url || '').startsWith('http') ? String(url) : `${SITE_URL}${url || ''}`;

/** Remplace une balise unique du <head> (title, description, canonical…). */
function replaceTag(html, pattern, replacement) {
  if (!pattern.test(html)) return html;
  return html.replace(pattern, replacement);
}

/**
 * Applique les métadonnées d'une page au gabarit HTML de Vite.
 * @param {string} template gabarit `dist/index.html`
 * @param {object} meta résultat de buildRouteMeta()
 * @param {object[]} schemas blocs JSON-LD à ajouter
 * @param {string} fallback contenu HTML de repli pour les robots sans JavaScript
 */
function renderPage(template, meta, schemas, fallback) {
  let html = template;
  const canonical = `${SITE_URL}${meta.path || '/'}`;
  const image = absolute(meta.image);
  const robots = meta.robots || 'index,follow,max-image-preview:large,max-snippet:-1';

  html = replaceTag(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(meta.title)}</title>`);

  html = replaceTag(
    html,
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="description" content="${esc(meta.description)}" />`
  );

  html = replaceTag(
    html,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
    `<meta name="robots" content="${esc(robots)}" />`
  );

  html = replaceTag(
    html,
    /<link rel="canonical" href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${esc(canonical)}" />`
  );

  html = replaceTag(
    html,
    /<meta property="og:type" content="[^"]*"\s*\/?>/,
    `<meta property="og:type" content="${esc(meta.ogType || 'website')}" />`
  );
  html = replaceTag(
    html,
    /<meta property="og:url" content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${esc(canonical)}" />`
  );
  html = replaceTag(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${esc(meta.title)}" />`
  );
  html = replaceTag(
    html,
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:description" content="${esc(meta.description)}" />`
  );
  html = replaceTag(
    html,
    /<meta property="og:image" content="[^"]*"\s*\/?>/,
    `<meta property="og:image" content="${esc(image)}" />`
  );
  html = replaceTag(
    html,
    /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${esc(meta.title)}" />`
  );
  html = replaceTag(
    html,
    /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`
  );
  html = replaceTag(
    html,
    /<meta name="twitter:image" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image" content="${esc(image)}" />`
  );

  const headBlocks = schemas
    .filter(Boolean)
    .map(
      (schema) =>
        `    <script type="application/ld+json">${JSON.stringify(schema).replace(
          /</g,
          '\\u003c'
        )}</script>`
    )
    .join('\n');

  // Le SPA réécrit les balises à l'hydratation : ce bloc statique couvre les
  // robots et les aperçus de liens qui n'exécutent pas JavaScript.
  html = html.replace('</head>', `${headBlocks}\n  </head>`);

  if (fallback) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"></div>\n    <noscript>${fallback}</noscript>`
    );
  }

  return html;
}

async function writePage(routePath, html) {
  const clean = routePath.replace(/^\//, '');
  const dir = clean ? path.join(DIST, clean) : DIST;
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html, 'utf8');
}

function humanList(items, max = 40) {
  return items
    .slice(0, max)
    .map(
      (p) =>
        `<li><a href="${SITE_URL}/produit/${encodeURIComponent(p.slug || p.id)}">${esc(
          p.name
        )}</a> — ${esc(formatFcfa(p.price))}</li>`
    )
    .join('');
}

async function main() {
  const template = await readFile(path.join(DIST, 'index.html'), 'utf8');
  const today = new Date().toISOString().slice(0, 10);
  let count = 0;

  // 1. Fiches produit -------------------------------------------------------
  for (const product of products) {
    const category = categories.find((c) => c.id === product.category);
    const meta = buildRouteMeta({
      route: { name: 'product', param: product.slug },
      product,
      productCount: products.length,
    });
    const schema = buildProductSchema(product, { name: 'Pèrôkadô' });
    const breadcrumb = buildBreadcrumbSchema([
      { name: 'Accueil', url: '/' },
      ...(category ? [{ name: category.label, url: `/rayon/${category.id}` }] : []),
      { name: product.name, url: `/produit/${product.slug}` },
    ]);
    const fallback = `<h1>${esc(product.name)}</h1>
      <p>Prix : <strong>${esc(formatFcfa(product.price))}</strong> — ${
        Number(product.stock) > 0 ? 'En stock' : 'Sur commande'
      }.</p>
      <p>${esc(product.shortDescription || product.description || '')}</p>
      <p>Livraison Daloa 1 000 F, périphérie 1 500 F, expédition 2 000 F. Paiement Wave, Orange Money, MTN MoMo, Moov Money ou Djamo.</p>`;
    await writePage(meta.path, renderPage(template, meta, [schema, breadcrumb], fallback));
    count += 1;
  }

  // 2. Rayons ---------------------------------------------------------------
  for (const category of categories) {
    const items = products.filter((p) => p.category === category.id);
    const meta = buildRouteMeta({
      route: { name: 'rayon', param: category.id },
      category: { ...category, count: items.length },
      productCount: products.length,
    });
    const listSchema = buildStoreItemListSchema(items, categories);
    const breadcrumb = buildBreadcrumbSchema([
      { name: 'Accueil', url: '/' },
      { name: category.label, url: `/rayon/${category.id}` },
    ]);
    const fallback = `<h1>${esc(category.label)}</h1>
      <p>${items.length} articles livrés à Daloa, Issia, Vavoua et partout en Côte d’Ivoire.</p>
      <ul>${humanList(items)}</ul>`;
    await writePage(meta.path, renderPage(template, meta, [listSchema, breadcrumb], fallback));
    count += 1;
  }

  // 3. Villes desservies ----------------------------------------------------
  for (const city of CITIES) {
    const meta = buildRouteMeta({
      route: { name: 'ville', param: city.slug },
      city,
      productCount: products.length,
    });
    if (!meta?.path || meta.robots) continue; // ville inconnue : on ne pré-rend rien
    const breadcrumb = buildBreadcrumbSchema([
      { name: 'Accueil', url: '/' },
      { name: `Livraison à ${city.name}`, url: `/ville/${city.slug}` },
    ]);
    const fallback = `<h1>${esc(city.title)}</h1><p>${esc(city.intro)}</p>
      <ul>${(city.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`;
    await writePage(meta.path, renderPage(template, meta, [breadcrumb], fallback));
    count += 1;
  }

  // 4. Marketplace et recherche --------------------------------------------
  const marketplaceMeta = buildRouteMeta({
    route: { name: 'marketplace' },
    productCount: products.length,
  });
  await writePage(
    '/marketplace',
    renderPage(
      template,
      marketplaceMeta,
      [
        buildBreadcrumbSchema([
          { name: 'Accueil', url: '/' },
          { name: 'Marché des vendeurs', url: '/marketplace' },
        ]),
      ],
      '<h1>Marché des vendeurs Pèrôkadô</h1><p>Les commerçants partenaires de Daloa vendent sur Pèrôkadô. Vendez aussi : boutique gratuite, vous fixez votre prix, nous livrons.</p>'
    )
  );
  count += 1;

  const searchMeta = buildRouteMeta({ route: { name: 'search' }, query: '', productCount: products.length });
  await writePage(
    '/recherche',
    renderPage(
      template,
      { ...searchMeta, title: 'Recherche | Pèrôkadô Daloa', robots: 'noindex, follow' },
      [],
      '<h1>Rechercher un article</h1><p>434 articles : électroménager, quincaillerie, motos, mode, maison.</p>'
    )
  );
  count += 1;

  console.log(`Pré-rendu : ${count} pages écrites dans dist/ (${today}).`);
}

main().catch((err) => {
  console.error('Échec du pré-rendu :', err);
  process.exit(1);
});

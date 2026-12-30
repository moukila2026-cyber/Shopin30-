// =============================================================================
// PÈRÔKADÔ — Fiches produits : photos NETTES, plus de 3D déformante
//
// Retour client : « le relief 3D déforme entièrement les contours des
// produits ». Décision : l'affichage 3D est annulé sur toutes les fiches.
// La visionneuse affiche les vraies photos en object-contain, sans pivot
// ni compression : les contours restent exacts, l'image entière visible.
//
// Garde-fous associés :
// - chaque produit du catalogue statique a une vraie photo (fichier présent) ;
// - l'article Marketplace sans photo (« Samsung A18 ») est supprimé au
//   déploiement par le script branché au build, et la vitrine publique
//   n'affiche jamais un article sans photo (filtre serveur).
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';

const productCard = readFileSync('src/components/ProductCard.jsx', 'utf8');
const css = readFileSync('src/index.css', 'utf8');

test('Fiche produit : la 3D relief est retirée, les photos s’affichent nettes et entières', () => {
  assert.doesNotMatch(productCard, /Product3DViewer/, 'plus de viewer 3D relief sur les fiches');
  assert.doesNotMatch(productCard, /Vue 3D/, 'plus de bascule « Vue 3D »');
  assert.doesNotMatch(productCard, /images\/depth\//, 'plus aucune carte de profondeur chargée sur les fiches');
  assert.doesNotMatch(productCard, /depthFileFor/, 'anciens helpers de profondeur retirés');
  assert.match(productCard, /export function ProductPhotoViewer/, 'visionneuse photo branchée');
  assert.match(productCard, /<ProductPhotoViewer/, 'la fiche monte la visionneuse photo');
  assert.match(productCard, /h-full w-full object-contain/, 'photo entière, jamais rognée');
});

test('Aucune déformation des contours sur les fiches', () => {
  assert.doesNotMatch(productCard, /rotateY\(/, 'plus de pivot qui comprime la photo');
  assert.doesNotMatch(productCard, /tiltCompression/, 'plus de compression horizontale de l’image');
  assert.doesNotMatch(productCard, /Math\.max\(-70, Math\.min\(70/, 'plus de pivot simulé ±70°');
  assert.match(css, /\.p360-stage/, 'scène photo stylée conservée');
});

test('Catalogue : chaque produit a une vraie photo', () => {
  assert.ok(INITIAL_PRODUCTS.length > 0, 'catalogue chargé');
  const sansPhoto = INITIAL_PRODUCTS
    .filter((p) => !p.imageUrl || !String(p.imageUrl).trim())
    .map((p) => p.id || p.name);
  assert.deepEqual(sansPhoto, [], 'aucun produit sans photo dans le catalogue');
  const fichiersManquants = INITIAL_PRODUCTS
    .filter((p) => String(p.imageUrl).startsWith('/images/') && !existsSync(`public${p.imageUrl}`))
    .map((p) => p.id);
  assert.deepEqual(fichiersManquants, [], 'chaque photo référencée existe dans public/');
});

test('Marketplace : l’article sans photo est supprimé au déploiement et masqué publiquement', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.match(pkg.scripts.build, /supprimer-article-sans-image/, 'le build de production lance la suppression');
  const script = readFileSync('scripts/supprimer-article-sans-image.mjs', 'utf8');
  assert.match(script, /Samsung A18/, 'cible identifiée : « Samsung A18 » sans photo');
  const store = readFileSync('server/store.js', 'utf8');
  assert.match(store, /TRIM\(p\.image_url\) <> ''/, 'vitrine marketplace : aucun article sans photo');
});

// =============================================================================
// PÈRÔKADÔ — Mode sombre global, rotation 360° des fiches produits,
// visite guidée 3D des rayons.
// - Thème clair par défaut, choix persisté (localStorage), script anti-flash
//   dans index.html : aucun clignotement au rechargement.
// - Les zones photo produit (.keep-light) gardent leur fond clair studio :
//   les photos catalogue sont cadrées sur fond blanc.
// - Le viewer 360° tourne réellement à travers les vues des produits qui en
//   ont ≥ 3 ; les autres fiches pivotent en 3D simulée (±70°) sans photo
//   inventée.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CATEGORIES, INITIAL_PRODUCTS } from '../shared/catalog.js';

const themeJs = readFileSync('src/lib/theme.js', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const app = readFileSync('src/App.jsx', 'utf8');
const header = readFileSync('src/components/Header.jsx', 'utf8');
const hero = readFileSync('src/components/Hero.jsx', 'utf8');
const hero3d = readFileSync('src/components/Hero3D.jsx', 'utf8');
const productCard = readFileSync('src/components/ProductCard.jsx', 'utf8');
const rayonTour = readFileSync('src/components/RayonTour.jsx', 'utf8');
const css = readFileSync('src/index.css', 'utf8');

test('Mode sombre global : thème persisté, anti-flash, bascule dans l’en-tête', () => {
  assert.match(themeJs, /THEME_STORAGE_KEY = 'perokado-theme'/, 'clé de persistance stable');
  assert.match(themeJs, /export function getInitialTheme/, 'thème initial lu au démarrage');
  assert.match(themeJs, /export function applyTheme/, 'application du thème centralisée');
  assert.match(themeJs, /classList\.toggle\('theme-dark'/, 'classe theme-dark sur <html>');
  assert.match(themeJs, /localStorage\.setItem/, 'le choix est persisté');
  // Script anti-flash : la classe est posée avant le premier rendu.
  assert.match(indexHtml, /perokado-theme/, 'script anti-flash branché sur la même clé');
  assert.match(indexHtml, /theme-dark/, 'classe sombre posée dès le <head>');
  // Bascule dans l’en-tête, pilotée par App.
  assert.match(app, /getInitialTheme/, 'App initialise le thème stocké');
  assert.match(app, /applyTheme\(theme\)/, 'App applique le thème');
  assert.match(app, /onToggleTheme=\{toggleTheme\}/, 'bascule passée à l’en-tête');
  assert.match(header, /onToggleTheme/, 'prop de bascule reçue par Header');
  assert.match(header, /\bMoon\b/, 'icône lune pour activer le sombre');
  assert.match(header, /\bSun\b/, 'icône soleil pour revenir au clair');
  assert.match(header, /aria-pressed/, 'état du thème exposé aux lecteurs d’écran');
});

test('Mode sombre : surfaces, textes et formulaires remappés, photos protégées', () => {
  assert.match(css, /html\.theme-dark \{/, 'bloc de thème présent');
  assert.match(css, /color-scheme: dark/, 'contrôles natifs sombres');
  assert.match(css, /html\.theme-dark \.bg-white \{ background-color: #21241d/, 'cartes blanches → surfaces sombres');
  assert.match(css, /html\.theme-dark \.text-\\\[\\#0F1111\\\] \{ color: #f4efe1/, 'texte principal crème sur sombre');
  assert.match(css, /html\.theme-dark \.text-\\\[\\#565959\\\] \{ color: #aaa58f/, 'texte secondaire adouci');
  assert.match(css, /html\.theme-dark \.border-\\\[\\#E6DFD2\\\] \{ border-color: rgba\(244, 239, 225, \.15\)/, 'bordures discrètes en sombre');
  assert.match(css, /html\.theme-dark input:not/, 'champs de saisie sombres');
  // Les photos produits restent sur fond clair studio dans les deux thèmes.
  assert.match(css, /html\.theme-dark \.keep-light \{ background-color: #ffffff/, 'zone photo protégée du remappage');
  assert.match(productCard, /keep-light/, 'la fiche produit marque sa zone photo');
});

test('Fiche produit : visionneuse photo branchée, sans déformation', () => {
  assert.match(productCard, /export function ProductPhotoViewer/, 'visionneuse photo exportée');
  assert.match(productCard, /<ProductPhotoViewer/, 'la fiche détail monte le viewer');
  assert.match(productCard, /key=\{product\.id\}/, 'le viewer repart de zéro à chaque produit');
  assert.match(productCard, /ArrowRight/, 'changement de vue au clavier (flèche droite)');
  assert.match(productCard, /ArrowLeft/, 'changement de vue au clavier (flèche gauche)');
  assert.match(productCard, /setPointerCapture/, 'glisser continu au doigt/souris');
  // Photos nettes : ni pivot déformant, ni relief 3D.
  assert.doesNotMatch(productCard, /rotateY/, 'plus de pivot qui déforme la photo');
  assert.doesNotMatch(productCard, /Product3DViewer/, 'plus de relief 3D sur les fiches');
  assert.doesNotMatch(productCard, /detailTiltRef/, 'ancien zoom manuel retiré');
  // Styles du viewer.
  assert.match(css, /\.p360-stage/, 'scène photo stylée');
  assert.match(css, /\.p360-badge/, 'badge compteur de vues');
  assert.match(css, /\.p360-progress/, 'barre de progression des vues');
});

test('Rotation 360° : de vraies fiches multi-vues existent dans le catalogue', () => {
  const multiViews = INITIAL_PRODUCTS.filter(
    (p) => Array.isArray(p.galleryUrls) && p.galleryUrls.length >= 3
  );
  assert.ok(
    multiViews.length >= 5,
    `au moins 5 fiches synchronisées proposent une vraie rotation 360° (trouvé ${multiViews.length})`
  );
  for (const fiche of multiViews) {
    assert.equal(
      new Set(fiche.galleryUrls).size,
      fiche.galleryUrls.length,
      `vues toutes distinctes pour ${fiche.id}`
    );
  }
});

test('Visite guidée 3D des rayons : carrousel coverflow branché partout', () => {
  assert.ok(existsSync('src/components/RayonTour.jsx'), 'composant RayonTour présent');
  assert.match(rayonTour, /export function RayonTour/, 'visite guidée exportée');
  assert.match(rayonTour, /CATEGORIES\.filter\(\(c\) => c\.id !== 'all'\)/, 'un rayon = une carte');
  assert.match(rayonTour, /aria-modal="true"/, 'plein écran modal accessible');
  assert.match(rayonTour, /Escape/, 'Échap ferme la visite');
  assert.match(rayonTour, /ArrowRight/, 'flèche droite pour voyager');
  assert.match(rayonTour, /ArrowLeft/, 'flèche gauche pour voyager');
  assert.match(rayonTour, /prefers-reduced-motion/, 'avance auto désactivée si mouvements réduits');
  assert.match(rayonTour, /onSelectCategory\?\.\(catId\)/, 'entrée directe dans le rayon choisi');
  // Les 13 rayons de la boutique deviennent 13 cartes de visite.
  assert.equal(CATEGORIES.filter((c) => c.id !== 'all').length, 13, '13 rayons en vitrine');
  // Styles coverflow 3D.
  assert.match(css, /\.rayon-tour-stage \{[^}]*perspective:/, 'perspective 3D de la scène');
  assert.match(css, /\.rayon-tour-card \{[^}]*preserve-3d/, 'cartes en relief 3D');
});

test('Visite guidée 3D : points d’entrée dans l’en-tête, le hero et App', () => {
  assert.match(header, /Rotate3d/, 'icône 3D dans l’en-tête');
  assert.match(header, /onOpenRayonTour/, 'bouton « Rayons 3D » de l’en-tête');
  assert.match(header, /Visite guidée/, 'libellé de la visite dans l’en-tête');
  assert.match(hero3d, /onOpenRayonTour/, 'prop reçue par la vitrine 3D');
  assert.match(hero3d, /Visite guidée des rayons/, 'CTA dans la vitrine 3D');
  assert.match(hero, /onOpenRayonTour=\{onOpenRayonTour\}/, 'Hero relaie l’ouverture');
  assert.match(app, /import \{ RayonTour \}/, 'App importe la visite');
  assert.match(app, /rayonTourOpen &&/, 'visite montée conditionnellement');
  assert.match(app, /<RayonTour/, 'visite rendue par App');
  assert.match(app, /setActiveCategory\(catId\)/, 'choisir un rayon filtre le catalogue');
});

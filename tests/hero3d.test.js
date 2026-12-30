// =============================================================================
// PÈRÔKADÔ — Vitrine 3D WebGL du hero + inclinaison 3D des cartes produits
// Three.js est chargé en différé (import dynamique) uniquement sur l'accueil ;
// repli CSS 3D si WebGL est indisponible ou si l'utilisateur a réduit les
// animations. Les cartes produits s'inclinent au survol, jamais au tactile.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';

const hero3d = readFileSync('src/components/Hero3D.jsx', 'utf8');
const hero = readFileSync('src/components/Hero.jsx', 'utf8');
const productCard = readFileSync('src/components/ProductCard.jsx', 'utf8');
const css = readFileSync('src/index.css', 'utf8');
const viteConfig = readFileSync('vite.config.js', 'utf8');

test('Vitrine 3D : Three.js en différé, carrousel cliquable, repli propre', () => {
  assert.match(hero3d, /import\('three'\)/, 'Three.js doit être chargé en différé');
  assert.match(hero3d, /TextureLoader/, 'les photos produits deviennent des textures');
  assert.match(hero3d, /Raycaster/, 'le clic sur une carte ouvre le produit');
  assert.match(hero3d, /onSelectProduct/, 'sélection produit branchée au catalogue');
  assert.match(hero3d, /prefers-reduced-motion/, 'repli si mouvements réduits');
  assert.match(hero3d, /hero3d-fallback/, 'repli CSS 3D prévu');
  assert.match(hero3d, /hero3d-front-chip/, 'étiquette du produit au premier plan');
  // Les produits mis en scène existent vraiment dans le catalogue.
  for (const id of [
    'tshirt-uni-sans-marque-sans-logo',
    'moto-apsonic-x1',
    'smart-frigo-4-portes-inverter-inox',
    'montre-casio-edifice-saphir-acier',
  ]) {
    assert.match(hero3d, new RegExp(id), `produit vedette absent : ${id}`);
    assert.ok(INITIAL_PRODUCTS.some((p) => p.id === id), `fiche absente du catalogue : ${id}`);
  }
});

test('Accueil : la vitrine 3D remplace l\u2019ancien carrousel plat', () => {
  assert.match(hero, /<Hero3D/, 'Hero doit monter la vitrine 3D');
  assert.doesNotMatch(hero, /const BANNERS/, 'ancien carrousel plat retiré');
  assert.doesNotMatch(hero, /slideIndex/, 'plus de rotation de bannières plates');
  assert.match(hero, /hero-cat-card/, 'cartes de rayons en relief');
  assert.match(viteConfig, /three3d/, 'Three.js isolé dans son propre chunk');
});

test('Cartes produits : inclinaison 3D au survol, jamais au tactile', () => {
  assert.match(productCard, /useTilt3d/, 'hook d\u2019inclinaison présent');
  assert.match(productCard, /pointerType !== 'mouse'/, 'tactile exclu de l\u2019inclinaison');
  assert.match(productCard, /prefers-reduced-motion/, 'mouvements réduits respectés');
  assert.match(productCard, /tilt3d/, 'classe 3D sur la carte');
  assert.match(productCard, /tilt-glare/, 'reflet lumineux au survol');
  assert.match(css, /\.tilt3d\s*\{/, 'transform en perspective dans le CSS');
  assert.match(css, /@keyframes card3d-in/, 'entrée en relief des cartes');
  assert.match(css, /\.hero3d-bg/, 'scène studio sombre du hero');
  assert.ok(existsSync('src/components/Hero3D.jsx'));
});

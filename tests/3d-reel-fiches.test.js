// =============================================================================
// PÈRÔKADÔ — Vraie 3D sur chaque fiche produit : relief WebGL déplacé par une
// carte de profondeur (Depth Anything V2 Small, modèle Apache-2.0) générée
// hors-ligne pour chaque photo du catalogue (public/images/depth/).
// Trois.js reste chargé en différé (chunk three3d), le viewer ne se monte
// que si la carte de profondeur existe et que WebGL est disponible ; sinon
// repli sur la rotation 360° multi-vues puis le pivot simulé hérités.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { INITIAL_PRODUCTS } from '../shared/catalog.js';

const viewer3d = readFileSync('src/components/Product3DViewer.jsx', 'utf8');
const productCard = readFileSync('src/components/ProductCard.jsx', 'utf8');
const css = readFileSync('src/index.css', 'utf8');

test('Cartes de profondeur : une carte 3D par photo du catalogue', () => {
  const dir = 'public/images/depth';
  assert.ok(existsSync(dir), 'le dossier des cartes de profondeur doit exister');
  const files = readdirSync(dir).filter((f) => f.endsWith('.jpg'));
  assert.ok(files.length >= 500, `au moins 500 cartes générées (trouvé ${files.length})`);
  // Chaque produit doté d'une vraie photo locale a sa carte primaire <id>.jpg.
  const manquantes = [];
  for (const p of INITIAL_PRODUCTS) {
    if (
      p.imageUrl &&
      p.imageUrl.startsWith('/images/') &&
      !p.imageUrl.includes('placeholder') &&
      !existsSync(`${dir}/${p.id}.jpg`)
    ) {
      manquantes.push(p.id);
    }
  }
  assert.deepEqual(manquantes, [], `cartes primaires manquantes : ${manquantes.slice(0, 5).join(', ')}`);
  // Une carte réelle n'est pas un fichier vide/uniforme : la moto de référence
  // doit peser plusieurs Ko (dégradés de profondeur compressés).
  const moto = statSync(`${dir}/moto-apsonic-x1.jpg`);
  assert.ok(moto.size > 3000, `carte moto non triviale (${moto.size} o)`);
});

test('Viewer 3D réel : maillage déplacé par la profondeur, lumière, orbite bornée', () => {
  assert.match(viewer3d, /import\('three'\)/, 'Three.js importé en différé');
  assert.match(viewer3d, /RoomEnvironment/, 'éclairage studio réaliste (environnement)');
  assert.match(viewer3d, /PlaneGeometry/, 'maillage subdivisé de la photo');
  assert.match(viewer3d, /computeVertexNormals/, 'normales recalculées : le relief réagit à la lumière');
  assert.match(viewer3d, /getImageData/, 'la carte de profondeur est échantillonnée par sommet');
  assert.match(viewer3d, /MAX_AZIMUTH/, 'orbite latérale bornée (±42°)');
  assert.match(viewer3d, /setPointerCapture/, 'orbite au glisser doigt/souris');
  assert.match(viewer3d, /pinch|Pinch|pointers\.size === 2/, 'zoom au pincement');
  assert.match(viewer3d, /prefers-reduced-motion/, 'balancement désactivé si mouvements réduits');
  assert.match(viewer3d, /geometry\.dispose\(\)/, 'nettoyage GPU au démontage');
  assert.match(viewer3d, /export function supportsWebGL3d/, 'détection WebGL avant montage');
});

test('Fiche produit : la vue 3D réelle est le mode par défaut, replis conservés', () => {
  assert.match(productCard, /import \{ Product3DViewer, supportsWebGL3d \}/, 'viewer 3D branché');
  assert.match(productCard, /<Product3DViewer/, 'fiche montée avec le viewer 3D');
  assert.match(productCard, /\/images\/depth\//, 'cartes servies depuis public/images/depth');
  assert.match(productCard, /depthProbeCache/, 'sondage de la carte mis en cache');
  assert.match(productCard, /probe\.onload/, 'la 3D ne se monte que si la carte répond');
  assert.match(productCard, /mode === '3d'/, 'bascule de mode gérée dans le viewer existant');
  assert.match(productCard, /Vue 3D/, 'bascule explicite Vue 3D / Rotation 360°');
  assert.match(productCard, /Rotation 360°/, 'la rotation multi-vues reste accessible');
  // Repli historique toujours présent pour les produits sans carte/WebGL.
  assert.match(productCard, /Math\.max\(-70, Math\.min\(70/, 'pivot simulé conservé en dernier repli');
  assert.match(productCard, /const isMulti = count >= 3/, 'rotation par les vues conservée');
  // Styles du viewer et de la barre de modes.
  assert.match(css, /\.p3d-wrap canvas/, 'canvas 3D plein cadre, tactile capturé');
  assert.match(css, /\.p360-modebar/, 'barre de bascule Vue 3D / 360° stylée');
  assert.match(css, /\.p3d-shadow/, 'ombre portée dynamique de la vue 3D');
});

test('Présentation : les photos restent entièrement visibles (aucun rognage)', () => {
  // Viewer 3D : cadrage exact calculé sur les coins de la boîte occupée
  // par le relief (z jusqu'à MAX_DISP), pour garder le produit entier
  // dans le cadre à toute rotation d'orbite.
  assert.match(viewer3d, /s \+ Math\.max\(u \/ tanH, v \/ tanV\)/, 'cadrage exact par les coins de la boîte du relief');
  assert.match(viewer3d, /need \* 1\.06/, 'marge de sécurité du cadrage 3D');
  // Le canvas WebGL doit suivre la taille du cadre en % : avec
  // setSize(..., false), sans style il s'affiche en pixels × pixelRatio
  // et déborde du cadre sur les téléphones (produit énorme et coupé).
  assert.match(viewer3d, /style\.width = '100%'/, 'canvas dimensionné en % côté JS');
  assert.match(css, /\.p3d-wrap canvas \{[^}]*width: 100%;[^}]*height: 100%;/, 'canvas 3D limité à la taille du cadre côté CSS');
  assert.match(viewer3d, /0\.38 \* Math\.max\(planeW, planeH\)/, 'relief borné pour rester dans le cadre');
  // Cartes produits : aucun agrandissement au survol, jamais de object-cover.
  for (const name of ['ProductCard', 'Hero', 'CityPage', 'NotFoundPage']) {
    const src = readFileSync(`src/components/${name}.jsx`, 'utf8');
    assert.doesNotMatch(src, /group-hover:scale-/, `${name} : pas d'agrandissement au survol qui rognerait les photos`);
    assert.doesNotMatch(src, /object-cover/, `${name} : images produits en contain, jamais cover`);
  }
  // Carrousel d'accueil : survol doux qui ne fait pas déborder les cartes.
  assert.match(productCard, /Product3DViewer/, 'sanity : intégration toujours en place');
  const hero3dSrc = readFileSync('src/components/Hero3D.jsx', 'utf8');
  assert.match(hero3dSrc, /mesh === hovered \? 1\.08 : 1/, 'zoom carrousel modéré (1.08x)');
  assert.doesNotMatch(hero3dSrc, /hovered \? 1\.2/, 'ancien zoom 1.2 du carrousel retiré');
});

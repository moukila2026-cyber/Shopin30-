// =============================================================================
// PÈRÔKADÔ — Page d'accueil convertissante : la boutique est une boutique EN
// LIGNE (plus de « boutique 3D »), chiffres réels animés, vidéo explicative
// « comment acheter et vendre », pas-à-pas acheteurs/vendeurs et doubles CTA.
// Aucun chiffre de preuve sociale inventé : seuls le catalogue (articles,
// rayons) et les services affichés (Mobile Money, QR, livraison dès 1 000 F)
// sont mis en avant.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const hero3d = readFileSync('src/components/Hero3D.jsx', 'utf8');
const hero = readFileSync('src/components/Hero.jsx', 'utf8');
const sections = readFileSync('src/components/CommentCaMarche.jsx', 'utf8');

test('Hero : boutique en ligne de Daloa, plus de « boutique 3D »', () => {
  assert.doesNotMatch(hero3d, /BOUTIQUE 3D — DALOA/, 'badge boutique 3D retiré');
  assert.match(hero3d, /BOUTIQUE EN LIGNE — DALOA/, 'badge boutique en ligne');
  assert.match(hero3d, /livré chez vous\./, 'titre orienté livraison, pas relief');
  assert.doesNotMatch(hero3d, /en plein relief/, 'ancien slogan relief retiré');
  assert.doesNotMatch(hero3d, /articles à explorer en 3D/, 'promesse 3D retirée du texte');
  assert.doesNotMatch(hero3d, /tourner la vitrine/, 'ancienne aide carrousel retirée');
  assert.match(hero3d, /Découvrir la boutique/, 'CTA principal vers la boutique');
  assert.match(hero3d, /commandez en ligne/i, 'paragraphe commerce en ligne');
});

test('Accueil : chiffres réels animés (articles, rayons, livraison, QR)', () => {
  assert.match(sections, /useCountUp/, 'compteurs animés au scroll');
  assert.match(sections, /IntersectionObserver/, 'animation déclenchée à l’apparition');
  assert.match(sections, /articles sur la boutique/, 'stat articles ( catalogue réel )');
  assert.match(sections, /rayons à explorer/, 'stat rayons');
  assert.match(sections, /1 000 F/, 'livraison dès 1 000 F mise en avant');
  assert.match(sections, /24\/7/, 'suivi QR 24/7');
  assert.match(sections, /Orange Money, MTN MoMo, Moov Money, Djamo/, 'moyens Mobile Money réels');
  assert.doesNotMatch(sections, /clients satisfaits|commandes livrées/i, 'aucune preuve sociale inventée');
});

test('Vidéo explicative : lecteur, poster et pas-à-pas acheter/vendre', () => {
  assert.match(sections, /<video/, 'lecteur vidéo intégré');
  assert.match(sections, /\/videos\/comment-ca-marche\.mp4/, 'vidéo comment acheter/vendre');
  assert.match(sections, /comment-ca-marche-poster\.jpg/, 'affiche de la vidéo');
  assert.match(sections, /id="comment-ca-marche"/, 'ancre de section');
  assert.match(sections, /Pour acheter/, 'parcours acheteur');
  assert.match(sections, /Pour vendre/, 'parcours vendeur');
  assert.match(sections, /commission de 10 %/, 'commission vendeur expliquée (gains intacts)');
  assert.match(sections, /sans créer de compte/, 'commande sans compte (service réel)');
  assert.ok(existsSync('public/videos/comment-ca-marche.mp4'), 'fichier vidéo livré');
  const size = statSync('public/videos/comment-ca-marche.mp4').size;
  assert.ok(size > 500_000, `vidéo substantielle (${size} o)`);
  assert.ok(size < 20_000_000, `vidéo raisonnable pour le mobile (${size} o)`);
  assert.ok(existsSync('public/videos/comment-ca-marche-poster.jpg'), 'poster livré');
});

test('Accueil : doubles CTA boutique / vendeur et montage dans Hero', () => {
  assert.match(hero, /import \{ CommentCaMarche \}/, 'sections importées dans Hero');
  assert.match(hero, /<CommentCaMarche products=\{products\} \/>/, 'sections rendues sur l’accueil');
  assert.match(sections, /Ouvrir la boutique/, 'CTA acheteur');
  assert.match(sections, /id: 'catalogue'|getElementById\('catalogue'\)/, 'CTA acheteur vers le catalogue');
  assert.match(sections, /href="\/vendeur"/, 'CTA vendeur vers l’espace vendeur');
  assert.match(sections, /Ouvrir ma boutique vendeur/, 'libellé CTA vendeur');
});

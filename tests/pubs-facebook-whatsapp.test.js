// =============================================================================
// PÈRÔKADÔ — Campagne pubs Facebook / WhatsApp : 2 vidéos 30 s + 3 affiches
//
// Livrables versionnés régénérables (voir scripts/generer-pubs-*.py) :
// - public/videos/pub-perokado-acheteurs-30s.mp4  (vertical 720x1280, voix off)
// - public/videos/pub-perokado-vendeurs-30s.mp4   (vertical 720x1280, voix off)
// - public/images/ads/affiche-perokado-*.jpg      (1080x1350, format feed 4:5)
// Garde-fous : fichiers présents et substantiels, dimensions des affiches,
// scripts de génération versionnés.
// =============================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

function jpegSize(path) {
  const buf = readFileSync(path);
  assert.equal(buf[0], 0xff, `${path} : signature JPEG`);
  assert.equal(buf[1], 0xd8, `${path} : signature JPEG`);
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9)) { i += 2; continue; }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error(`${path} : segment SOF introuvable`);
}

test('Pubs vidéo : les 2 vidéos verticales 30 s existent et sont substantielles', () => {
  for (const name of ['pub-perokado-acheteurs-30s.mp4', 'pub-perokado-vendeurs-30s.mp4']) {
    const path = `public/videos/${name}`;
    assert.ok(existsSync(path), `${path} présent`);
    const { size } = statSync(path);
    assert.ok(size > 500_000 && size < 20_000_000, `${path} : poids raisonnable (${size} octets)`);
    const head = readFileSync(path).subarray(4, 12).toString('latin1');
    assert.match(head, /ftyp/, `${path} : conteneur MP4`);
  }
});

test('Affiches pub : les 3 affiches existent en 1080x1350', () => {
  for (const name of [
    'affiche-perokado-acheteurs.jpg',
    'affiche-perokado-vendeurs.jpg',
    'affiche-perokado-paiement-securise.jpg',
    'affiche-fetes-meilleures-ventes.jpg',
  ]) {
    const path = `public/images/ads/${name}`;
    assert.ok(existsSync(path), `${path} présent`);
    assert.ok(statSync(path).size > 50_000, `${path} : image substantielle`);
    assert.deepEqual(jpegSize(path), { width: 1080, height: 1350 }, `${path} : format 4:5 feed Facebook/WhatsApp`);
  }
});

test('Pubs régénérables : les scripts de génération sont versionnés', () => {
  assert.ok(existsSync('scripts/generer-pubs-videos.py'), 'moteur vidéo versionné');
  assert.ok(existsSync('scripts/generer-affiches-pubs.py'), 'générateur d’affiches versionné');
  const moteur = readFileSync('scripts/generer-pubs-videos.py', 'utf8');
  assert.match(moteur, /pub-acheteurs\.mp3/, 'voix off acheteurs documentées');
  assert.match(moteur, /pub-vendeurs\.mp3/, 'voix off vendeurs documentées');
});

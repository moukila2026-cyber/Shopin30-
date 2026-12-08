import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARRIVAGE_DECEMBRE_2026_PRODUCTS } from '../shared/arrivage-decembre-2026.js';
import { PRODUCT_GALLERIES } from '../shared/productGalleries.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Arrivage du 8 décembre : visuels WebP présents, fiches et stocks annoncés cohérents', async () => {
  assert.equal(ARRIVAGE_DECEMBRE_2026_PRODUCTS.length, 17);
  const shoes = ARRIVAGE_DECEMBRE_2026_PRODUCTS.find((product) => product.id === 'chaussures-nike-air-max-tn-lacoste');
  assert.ok(shoes);
  assert.equal(shoes.price, 15000);
  assert.equal(shoes.stock, 0, 'ne pas publier une quantité de chaussures non fournie');
  assert.equal(PRODUCT_GALLERIES[shoes.id].extraImages.length, 1);

  const watches = ARRIVAGE_DECEMBRE_2026_PRODUCTS.filter((product) => product.id.startsWith('montre-'));
  assert.equal(watches.length, 16);
  assert.ok(watches.every((product) => product.stock === 15));

  const imagePaths = ARRIVAGE_DECEMBRE_2026_PRODUCTS.flatMap((product) => [
    product.imageUrl,
    ...(product.galleryUrls || []),
  ]);
  for (const imagePath of new Set(imagePaths)) {
    const filePath = path.join(root, 'public', imagePath.replace(/^\//, ''));
    await access(filePath);
    const bytes = await readFile(filePath);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok((await stat(filePath)).size < 300_000, `${imagePath} doit rester légère`);
  }
});

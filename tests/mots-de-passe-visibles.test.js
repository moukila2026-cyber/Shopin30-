import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('composant œil : bascule afficher / masquer accessible au clavier comme à la souris', () => {
  const src = read('src/components/PasswordInput.jsx');
  assert.ok(src.includes("visible ? 'text' : 'password'"), 'le type bascule entre text et password');
  assert.ok(src.includes('EyeOff') && src.includes('Eye'), 'icônes œil ouvert / œil barré');
  assert.ok(src.includes('Afficher le mot de passe'), 'libellé accessible « Afficher »');
  assert.ok(src.includes('Masquer le mot de passe'), 'libellé accessible « Masquer »');
  assert.ok(src.includes('aria-pressed'), 'état annoncé aux lecteurs d’écran');
  assert.ok(src.includes('type="button"'), 'ne soumet jamais le formulaire');
  assert.ok(src.includes('useState(false)'), 'masqué par défaut');
});

test('partout où l’on tape un mot de passe, il y a l’œil', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.jsx')) files.push(full);
    }
  };
  walk(new URL('../src', import.meta.url).pathname);

  const offenders = files.filter((f) => readFileSync(f, 'utf8').includes('type="password"'));
  assert.deepEqual(
    offenders.map((f) => f.split('/src/')[1]),
    [],
    'aucun champ password brut ne doit subsister sans bouton œil',
  );

  const expectations = {
    'src/admin/AdminApp.jsx': 1, // connexion administrateur / code agent
    'src/components/AccountModal.jsx': 4, // connexion, inscription ×2, suppression de compte
    'src/vendor/VendorApp.jsx': 5, // connexion, inscription ×2, changement de mot de passe ×2
  };
  for (const [rel, count] of Object.entries(expectations)) {
    const src = read(rel);
    const uses = (src.match(/<PasswordInput/g) || []).length;
    assert.equal(uses, count, `${rel} : ${count} champ(s) avec œil attendu(s), ${uses} trouvé(s)`);
    assert.ok(src.includes("from '"), `${rel} importe le composant`);
  }
});

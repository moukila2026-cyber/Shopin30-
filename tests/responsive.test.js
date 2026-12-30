// Tests statiques de responsivité (Pèrôkadô).
// Vérifie que les correctifs « plateforme complètement responsive » restent en
// place : pas de piège de centrage + overflow dans les modales, grilles mobiles,
// en-tête qui ne déborde pas sur petit écran, filtres repliables sous lg,
// garde-fous iOS (inputs en 16px) et viewport sur les pages statiques.
// (Pas d'outil visuel disponible : on valide le marquage produit.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

test('AccountModal : ouverture mobile sans piège de centrage ni doble scroll', () => {
  const src = read('src/components/AccountModal.jsx');
  // Fond : items-start sur mobile (le panier défile depuis le haut, jamais
  // rogné), centré dès sm.
  assert.match(
    src,
    /fixed inset-0 z-50 flex items-start sm:items-center justify-center[\s\S]*?overflow-y-auto overscroll-contain/,
    'le fond de la modale compte doit utiliser items-start sm:items-center + overflow-y-auto'
  );
  // Un seul contexte de défilement : plus de max-h imbriqué dans le panier.
  assert.ok(
    !src.includes('max-h-[80dvh]'),
    'le panier intérieur ne doit plus imposer un second scroll (max-h-[80dvh])'
  );
  assert.ok(
    src.includes('sm:my-auto'),
    'le panier reste centré à partir de sm'
  );
  // Formulaire d'inscription : une colonne sur téléphone, deux dès sm.
  const grids = src.match(/grid grid-cols-1 sm:grid-cols-2 gap-3/g) || [];
  assert.ok(
    grids.length >= 3,
    `les 3 groupes de champs (identité, ville/quartier, mots de passe) doivent passer en une colonne sur mobile — trouvé ${grids.length}`
  );
  assert.ok(
    !src.includes('grid grid-cols-2 gap-3'),
    'aucun champ ne doit rester en 2 colonnes fixes sur petit écran'
  );
  // Message d'erreur : texte long cassable (pas de débordement horizontal).
  assert.match(src, /break-words/);
});

test('Fiche produit : modale défilable sans conflit overflow', () => {
  const src = read('src/components/ProductCard.jsx');
  const modalLine = (src.split('\n').find((l) => l.includes('max-w-7xl')) || '');
  assert.match(
    modalLine,
    /overflow-x-hidden overflow-y-auto/,
    'le panneau produit doit défilement vertical + masquer l horizontal, sans overflow-hidden contradictoire'
  );
  assert.ok(
    !/overflow-hidden[^"]*overflow-y-auto/.test(modalLine),
    'overflow-hidden ne doit pas coexister avec overflow-y-auto sur le panneau'
  );
});

test('Suivi de commande : le fond de la modale défile sur petit écran', () => {
  const src = read('src/components/OrderTrackerModal.jsx');
  assert.match(
    src,
    /fixed inset-0 z-50 flex items-center justify-center p-4 bg-black\/65 overflow-y-auto overscroll-contain/,
    'la superposition du suivi doit autoriser le défilement vertical'
  );
  assert.match(src, /max-h-\[92dvh\] flex flex-col/);
  assert.match(src, /overflow-y-auto/);
});

test('Autres superpositions : légale, zone et panier restent bornées', () => {
  const legal = read('src/components/LegalAndCookies.jsx');
  // Panier borné + défilement sur l'enfant (en-tête collant du panneau).
  assert.match(legal, /max-h-\[90dvh\] flex flex-col overflow-hidden/);
  assert.match(legal, /overflow-y-auto space-y-4/);

  const header = read('src/components/Header.jsx');
  assert.match(header, /max-h-\[75vh\] overflow-y-auto/);
  // Tiroir mobile borné en largeur.
  assert.match(header, /w-80 max-w-\[86vw\]/);
  // Bandeau « Livrer à… » visible sous md (sélecteur de zone en haut masqué).
  assert.match(header, /md:hidden w-full bg-\[#59614C\]/);
});

test('En-tête : la barre d icônes ne déborde pas sur petit écran', () => {
  const src = read('src/components/Header.jsx');
  // Suivi et Espace vendeur déplacés vers lg+ (déjà présents dans la
  // sous-barre défilante et le tiroir) : Compte et Panier restent visibles.
  assert.match(
    src,
    /className="hidden lg:flex flex-col justify-center px-2 sm:px-2\.5 py-1 rounded-sm border border-transparent/,
    'le bouton de suivi doit être masqué sous lg'
  );
  assert.match(
    src,
    /className="hidden lg:flex flex-col justify-center px-2 sm:px-2\.5 py-1 rounded-sm border border-\[#C6743B\]\/60/,
    'le bouton Espace vendeur doit être masqué sous lg'
  );
  // La sous-barre garde l entrée vendeur jusqu à lg.
  assert.match(
    src,
    /className="lg:hidden px-2\.5 py-1\.5 rounded-sm border border-\[#C6743B\]/,
    'la sous-barre doit proposer Espace vendeur sous lg'
  );
  // La barre de recherche peut se comprimer au lieu de faire déborder le bandeau.
  assert.match(src, /hidden sm:flex flex-1 relative min-w-0/);
  // Bouton Mon compte toujours visible (fonctionnalité comptes facultatifs).
  assert.match(src, /onClick=\{onOpenAccount\}/);
  // Recherche mobile séparée sous sm.
  assert.match(src, /sm:hidden px-2\.5 pb-2\.5/);
});

test('Catalogue : filtres repliables sous lg et grilles 2 colonnes sur mobile', () => {
  const src = read('src/App.jsx');
  // État de la bascule mobile.
  assert.match(
    src,
    /const \[mobileFiltersOpen, setMobileFiltersOpen\] = React\.useState\(false\)/,
    'état des filtres mobiles attendu'
  );
  // Bascule visible uniquement sous lg, aria-expanded pour l accessibilité.
  assert.match(
    src,
    /w-full lg:hidden flex items-center justify-between gap-2 py-2 px-3 mb-3 rounded/,
    'bouton « Filtres & rayons » visible sous lg'
  );
  assert.match(src, /aria-expanded=\{mobileFiltersOpen\}/);
  // Contenu replié sous lg, toujours déplié à partir de lg.
  assert.match(
    src,
    /\$\{mobileFiltersOpen \? 'block' : 'hidden'\} lg:block space-y-5/,
    'contenu des filtres : replié sous lg, déplié sur desktop'
  );
  // Colonne de filtres pleine largeur sous lg, en colonne avec la grille.
  assert.match(src, /grid grid-cols-1 lg:grid-cols-12 gap-5 items-start/);
  // Grille produits : 2 colonnes sur téléphone, 3 dès md, 4 dès xl.
  assert.match(src, /grid-cols-2 md:grid-cols-3 xl:grid-cols-4/);
  // Barre de résultats : empilée sous sm.
  assert.match(
    src,
    /flex flex-col sm:flex-row sm:items-center justify-between gap-2/,
    'barre de résultats triée empilée sur mobile'
  );
});

test('Panier : tiroir pleine hauteur avec un seul scroll et formulaires en colonne', () => {
  const src = read('src/components/CartDrawer.jsx');
  assert.match(src, /h-full min-h-0 flex flex-col/);
  // Zones défilantes avec contexte unique (min-h-0 + overflow-y-auto).
  const scrollZones = src.match(/flex-1 min-h-0 overflow-y-auto overscroll-contain/g) || [];
  assert.ok(scrollZones.length >= 2, 'étapes panier/commande/confirmation défilantes attendues');
  // Formulaire de commande : ville/quartier et mot de passe en une colonne sur mobile.
  const grids = src.match(/grid sm:grid-cols-2 gap-3/g) || [];
  assert.ok(grids.length >= 2, 'les paires de champs du checkout doivent rester en sm:grid-cols-2');
  assert.ok(
    !src.includes('grid-cols-2 gap-3') || !/className="grid grid-cols-2/.test(src),
    'aucun formulaire ne doit imposer 2 colonnes sur téléphone'
  );
});

test('index.css : garde-fous iOS et pas de scroll horizontal global', () => {
  const css = read('src/index.css');
  assert.match(
    css,
    /@media \(max-width: 639px\)[\s\S]{0,200}?input,\s*select,\s*textarea[^{]*\{[^}]*font-size:\s*16px/,
    'inputs en 16px sous 640px (anti-zoom iOS)'
  );
  assert.match(css, /body\s*\{[^}]*overflow-x:\s*hidden/, 'pas de scroll horizontal global');
});

test('Toutes les pages HTML ont un viewport responsive', () => {
  const htmlFiles = ['index.html', 'admin.html', 'vendor.html'];
  for (const f of htmlFiles) {
    const html = read(f);
    assert.match(
      html,
      /name="viewport" content="width=device-width, initial-scale=1\.0/,
      `${f} doit déclarer un viewport responsive`
    );
  }
  // Pages statiques servies telles quelles.
  const staticDir = join(process.cwd(), 'public');
  const staticPages = [
    'legal/confidentialite.html',
    'legal/conditions.html',
    'paiement.html',
    'guides/quincaillerie-daloa.html',
    'guide-paiement-jeko.html',
  ].filter((p) => existsSync(join(staticDir, p)));
  assert.ok(staticPages.length >= 4, 'pages statiques attendues dans public/');
  for (const p of staticPages) {
    const html = readFileSync(join(staticDir, p), 'utf8');
    assert.match(
      html,
      /name="viewport" content="width=device-width, initial-scale=1/,
      `public/${p} doit déclarer un viewport`
    );
    assert.match(
      html,
      /@media\s*\(max-width:\s*(4\d{2}|5\d{2}|6\d{2}|7\d{2})px\)/,
      `public/${p} doit adapter sa mise en page sous ~700px`
    );
  }
});

test('Pages statiques : largeurs bornées et pas de débordement de texte', () => {
  const pages = ['public/legal/confidentialite.html', 'public/paiement.html'];
  for (const p of pages) {
    const html = read(p);
    assert.match(
      html,
      /max-width:\s*\d+px|width:\s*min\(\d+px/,
      `${p} doit border la largeur de colonne`
    );
    assert.match(html, /overflow-wrap|word-break|overflow-wrap:\s*anywhere/, `${p} doit casser les mots longs`);
  }
});

test('En-tête mobile : Compte / Rayons 3D / Thème en icônes seules', () => {
  const header = read('src/components/Header.jsx');
  // Les libellés des actions toujours visibles ne doivent pas réapparaître
  // dès 400 px : la rangée dépasserait l'écran et le panier serait coupé
  // à droite (constaté en production sur mobile, correctif 2026-12-30).
  assert.match(header, /hidden lg:inline/, 'libellé Compte réservé au desktop (lg+)');
  assert.match(
    header,
    /hidden min-\[1400px\]:inline/,
    'libellés Rayons 3D / Thème réservés aux très grands écrans'
  );
  // Restent uniquement les paires des boutons déjà masqués sous lg
  // (Suivi QR et Marketplace) : aucun autre libellé en min-[400px].
  assert.equal(
    (header.match(/min-\[400px\]:inline/g) || []).length,
    2,
    'seuls Suivi/Marketplace (masqués < lg) gardent un libellé dès 400px'
  );
  assert.equal((header.match(/min-\[400px\]:hidden/g) || []).length, 2);
  // La tagline du logo ne doit pas élargir le bloc entre 360 et 640 px.
  assert.doesNotMatch(header, /min-\[360px\]:block/, 'tagline du logo masquée sous sm');
});

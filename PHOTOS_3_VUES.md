# 📸 Les 3 vues d'un article — mode d'emploi

> Exigence : **chaque article de Pèrôkadô montre au moins 3 vues**, c'est-à-dire
> **3 variantes de couleur du même produit**. Les 3 vues se posent depuis la
> console admin **et** depuis l'Espace vendeur, et elles sont visibles
> **immédiatement** sur la boutique — aucun délai d'attente.

---

## 1. Où les ajouter

| Outil | Chemin | Qui |
|---|---|---|
| Console admin | https://www.perokado.com/admin → **Produits** → ouvrir la fiche → 3 emplacements photo + libellé de chaque coloris | toi |
| Espace vendeur | https://www.perokado.com/vendeur → **Mes articles** → ouvrir l'article → 3 emplacements photo + libellé | chaque partenaire, sur ses propres articles |

Chaque emplacement accepte **JPG, PNG ou WebP, 4 Mo maximum**. Le libellé
(« Rouge », « Bleu nuit », « Inox »…) est facultatif mais recommandé : il
s'affiche **sous la vignette** sur la fiche publique, avec le titre
« 3 vues — coloris disponibles ».

### Voir ce qui reste à faire

L'onglet **Catalogue** de `/admin` ouvre sur un compteur de couverture :

```
3 vues : 8/294 articles — 286 à compléter
[ Ne montrer que les 286 articles à compléter ]
```

Le bouton ne garde à l'écran que les articles auxquels il manque des vues : tu
travailles la liste, et elle se vide au fur et à mesure. Chaque fiche affiche
deux nombres, parce qu'ils ne mesurent pas la même chose :

```
Vues affichées : 1/3 · téléversées : 0/3 — 2 vues à ajouter
```

- **Vues affichées** — ce que voit le client (image principale + galerie). C'est
  le chiffre du statut CI `audit-marketplace`. Il peut être ≥ 1 sans aucun
  téléversement : 8 articles montrent déjà 3 vues venues du catalogue (les
  coloris des arrivages chaussures, par exemple).
- **Téléversées** — les photos que **toi** as posées sur les 3 emplacements.

Un article est conforme dès que **Vues affichées** atteint 3 ; poser tes propres
photos reste le moyen de garantir 3 vrais coloris **libellés**.

### Pourquoi c'est instantané

- `/api/catalog` et `/api/marketplace` sont servis en **`no-store`** : ni le
  navigateur ni le CDN ne gardent une ancienne copie.
- L'URL de chaque image contient **`v=<date de modification>`** : dès
  l'enregistrement, l'URL change, donc aucune image en cache ne peut s'afficher.
- Le service worker utilise *stale-while-revalidate* : il montre la nouvelle
  photo dès le rechargement suivant.

---

## 2. Intégration PAR LOT (plusieurs centaines d'articles d'un coup)

Pour un gros arrivage de photos, inutile de cliquer article par article :
range les fichiers dans un dossier et lance l'outil.

### Nommage des fichiers

Le séparateur entre l'identifiant de l'article et le numéro de vue est
**`--`** (double tiret), **`_`** ou **espace**. Le **tiret simple est refusé** :
les identifiants d'articles en contiennent déjà (`smart-cuisiniere-gaz-5-feux-inox`),
ce qui rendrait la lecture ambiguë.

```
smart-cuisiniere-gaz-5-feux-inox--1.jpg          → vue 1 (photo principale)
smart-cuisiniere-gaz-5-feux-inox--2.jpg          → vue 2
smart-cuisiniere-gaz-5-feux-inox--3.jpg          → vue 3
smart-cuisiniere-gaz-5-feux-inox--2--Rouge.jpg   → vue 2, libellé « Rouge »
tv-55-pouces-3_1.png                             → vue 1 (séparateur underscore)
sac-cuir-main 3.jpeg                             → vue 3 (séparateur espace)
```

L'identifiant de l'article est celui de sa fiche : il apparaît dans l'URL
(`/produit/<slug>`) et dans la console admin. Les sous-dossiers sont parcourus.

### Lancement

```bash
# 1. Essai à blanc : liste ce qui serait envoyé, n'écrit rien
DRY_RUN=1 node scripts/importer-vues-produits.mjs photos-a-integrer

# 2. Envoi réel sur perokado.com
ADMIN_PASSWORD='...' node scripts/importer-vues-produits.mjs photos-a-integrer

# Sur un serveur local, préciser la cible :
BASE_URL=http://127.0.0.1:3100 ADMIN_PASSWORD='...' \
  node scripts/importer-vues-produits.mjs photos-a-integrer
```

| Variable | Rôle |
|---|---|
| `ADMIN_PASSWORD` | obligatoire — mot de passe de la console `/admin` |
| `BASE_URL` | cible, défaut `https://www.perokado.com` |
| `DRY_RUN=1` | essaie à blanc, n'écrit rien |
| `SKIP_COMPLETS=1` | ignore les articles qui ont déjà leurs 3 vues |
| `DELAI_MS` | pause entre deux requêtes, défaut **400 ms** |

Le serveur accepte **180 requêtes/minute** : à 400 ms de pause un lot de
**600 images passe en ~4 minutes**. Si la limite est quand même atteinte,
l'outil fait une pause et reprend tout seul (jusqu'à 5 tentatives).

### Ce que l'outil garantit

- Il **vérifie chaque identifiant** dans le catalogue en ligne et signale les
  fichiers dont l'article n'existe pas — rien n'est envoyé au mauvais endroit.
- Il **refuse** les noms ambigus, les formats non acceptés et les images de
  plus de 4 Mo, en expliquant pourquoi.
- Il **ne touche jamais** au prix, au stock, à la description ni à la fiche :
  uniquement les 3 emplacements photo et leurs libellés.
- Il **conserve les libellés existants** quand le lot n'en précise pas.
- Il se **contrôle lui-même** à la fin : il relit le catalogue public et annonce
  combien d'articles du lot ont bien leurs 3 vues, plus la couverture totale.
- Il est **reprenable** : relancé sur le même dossier, il remplace les vues déjà
  posées et signale les échecs à reprendre.

---

## 3. Suivi de la couverture

Le statut GitHub **`audit-marketplace`**, publié sur chaque commit de `main`,
indique la couverture en direct :

```
Marketplace active 10%: 1 boutique, 3 articles part. (3 au cat.),
3 vues 0/3 part. et 8/298 total, maj 2026-11-29 15:40
```

- `3 vues X/Y part.` → articles **partenaires** ayant leurs 3 vues ;
- `X/Y total` → **tout le catalogue** ;
- `maj …` → dernière modification d'un article partenaire (preuve qu'une
  migration ou un téléversement a bien atteint la base en ligne).

---

## 4. Me confier un lot

Deux façons simples :

1. **Dans l'espace de travail** : dépose les photos dans un dossier
   `photos-a-integrer/` avec le nommage ci-dessus, et dis-moi « intègre les
   3 vues ». Je lance l'outil, je te donne le compte rendu et je vérifie la
   couverture en ligne.
2. **Depuis Google Drive** : donne-moi le lien du dossier (partage « tout
   personne disposant du lien »), je récupère les fichiers, je les renomme selon
   la convention et je les intègre.

Dans les deux cas je te rends le même compte rendu : images intégrées, articles
complets, échecs éventuels, et nouvelle couverture du catalogue.

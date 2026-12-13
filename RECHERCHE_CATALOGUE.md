# Recherche Pèrôkadô — tout le catalogue est désormais trouvable

**Date :** 12 décembre 2026 · **Branche :** `arena/ff626652-shopin30`

---

## 1. Le problème constaté

Beaucoup d'articles du catalogue **n'apparaissaient jamais** dans les résultats de
recherche. Mesuré sur les fiches du catalogue, avant correction :

| Ce que le client tapait | Résultats avant | Résultats après |
|---|---|---|
| `frigidaire` | **0** | 6 |
| `congelo` | **0** | 2 |
| `television` / `tv` | **0** | 4 |
| `visseuse` | **0** | 2 (clé à chocs, perceuse) |
| `chaise` | **0** | 1 |
| `tapis` | **0** | 2 |
| `brouette` | **0** | 3 (tricycles cargo) |
| `machine a laver` | 3 | 7 |
| `chaussures` | 1 | 45 |
| `perceuse` | 1 | 1 + les visseuses qui la mentionnent |
| `frigo` | quelques-uns | 13 — **les 10 articles du rayon Froid**, tous |

> Mesure sur le catalogue complet, puis sur 87 requêtes du quotidien : **plus aucune
> requête ne rend une page vide**. Les seuls mots qui ne trouvent rien
> (`meuleuse`, `matelas`, `thermos`, `glacière`, `bâche`, `tuyau`, `rallonge`, `étau`,
> `casio`) correspondent à des articles **absents du catalogue** : la recherche ne peut
> pas inventer une fiche, mais le message propose désormais de les commander par WhatsApp.

### Les 4 vraies causes

1. **La recherche exigeait TOUS les mots** (`tokens.every`). Un seul mot inconnu du
   catalogue (« casio », « homme », « 125 ») annulait toute la recherche → page vide.
   Un mot au pluriel ou mal orthographié suffisait à tout bloquer.
2. **Aucun synonyme, aucun pluriel, aucun accent géré.** « frigo » ne trouvait pas
   « Réfrigérateur », « télé » ne trouvait pas « Téléviseur », « godasses » ne
   trouvait pas « Chaussures ».
3. **Le filtre de prix restait actif pendant la recherche.** Un client qui avait
   laissé « Moins de 20 000 F » sélectionné ne voyait plus aucun frigo, même en
   tapant « frigo » — d'où l'impression que des articles « disparaissent ».
4. **La vue par rayon ne montrait que 8 articles** par section, sans indiquer
   combien il y en avait d'autres.

---

## 2. Ce qui a été corrigé

### a) Un vrai moteur de recherche (`shared/catalog.js`)

- **Accents, majuscules, pluriels** : `ÉCRAN` = `ecran`, `chaussures` = `chaussure`,
  `frigos` = `frigo`.
- **Synonymes du quotidien ivoirien** : frigo / frigidaire / réfrigérateur / congelo,
  télé / TV / téléviseur, machine à laver / lave-linge, gazinière / cuisinière,
  perceuse / visseuse / clé à chocs, godasses / baskets / sneakers / chaussures,
  sac à main / pochette, montre / chronographe, moto / tricycle / quad, etc.
- **Fautes de frappe tolérées** : `perceuze` trouve la perceuse, `frigidaire` trouve
  le réfrigérateur (une lettre de trop ou manquante sur les mots de 6 lettres et plus).
- **Préfixes** : `perceu` trouve la perceuse, `chauss` trouve les chaussures.
- **Classement par pertinence** : nom de l'article (12 pts) > badge (8) > rayon (6) >
  caractéristiques (4) > description (2). Le produit demandé passe devant, toujours.
  Un mot tapé exactement pèse plus qu'un synonyme (`télé` remonte le téléviseur avant
  l'écran d'une machine à laver).
- **Repli multi-mots** : si « chaussure homme » ne donne rien (aucun article ne
  contient « homme »), la recherche retire le mot qui bloque **et garde celui qui
  ramène le plus d'articles** (ici « chaussure » → 49 fiches) au lieu d'afficher
  une page vide.

### b) La recherche porte sur tout le catalogue (`src/App.jsx`)

- Le **rayon sélectionné et la tranche de prix sont ignorés** pendant une recherche :
  on cherche dans tout le catalogue, pas dans un sous-ensemble invisible.
- Les résultats sont **triés par pertinence** et le nombre total de correspondances
  est affiché.
- La vue par rayon affiche le **nombre exact d'articles** de chaque section et un
  bouton « Voir les N articles → » (plus de section qui semble s'arrêter à 8).

### c) Recherche partageable : `/recherche?q=frigo`

- L'URL se met à jour pendant la frappe : un lien de recherche peut être envoyé sur
  WhatsApp ; le client arrive directement sur ses résultats.
- La page de résultats est en `noindex` (une recherche n'a pas à être indexée par
  Google), titre et description adaptés au mot cherché.

### d) Plus aucun cul-de-sac

- **Rayons vides masqués** dans les menus (aujourd'hui : `alimentation`, 0 article) :
  personne ne tombe sur une section sans produit.
- Le compteur d'articles est affiché à côté de chaque rayon dans la colonne de
  gauche : on voit d'un coup d'œil que chaque section est remplie.
- Si vraiment aucun article ne correspond, la page propose **« Demander sur
  WhatsApp »** avec le terme recherché déjà écrit dans le message.

---

## 3. Vérifications automatiques

| Commande | Ce qu'elle garantit |
|---|---|
| `node scripts/audit-catalogue.mjs` | 434 articles (dont la Casio Edifice), identifiants/slugs uniques, **0 rayon inconnu**, 0 doublon, prix et stocks valides, photos présentes, **87 requêtes du quotidien testées : toutes ramènent des articles** |
| `npm test` | **86 tests passent**, dont les 9 nouveaux de `tests/recherche.test.js` : chaque article se retrouve en cherchant son propre nom, chaque mot-clé de son nom, les synonymes, les fautes de frappe, le repli multi-mots |

---

## 4. Deux points à ta main (pas corrigeables dans le code)

1. **Articles masqués dans la console** (`/gestion` → Produits, mention « · MASQUÉ ») :
   un article désactivé par erreur n'est visible nulle part sur la boutique. La
   console les affiche encore ; il suffit de cocher « actif » et d'enregistrer pour
   qu'il réapparaisse dans la recherche.
2. **Les articles qui n'existent pas encore dans le catalogue** ne peuvent pas être
   trouvés : `meuleuse`, `matelas`, `thermos`, `glacière`, `bâche`, `tuyau`,
   `rallonge`, `étau`. Dès qu'une fiche est créée dans `/gestion`, elle apparaît
   automatiquement dans la recherche (les tests le vérifient pour toutes les fiches).

> **Mise à jour du 13/12/2026 — la montre Casio Edifice a maintenant sa fiche** :
> 15 000 F, 27 en stock, rayon Mode, photo produit, page
> `/produit/montre-casio-edifice-saphir-acier`. Elle sort en tête des recherches
> « casio », « edifice », « montre casio », « saphir ».

## 5. Ce que le client voit maintenant

- Il tape « frigo », « télé », « godasses », « perceuze »… et il obtient des articles.
- Chaque rayon affiche son **nombre d'articles** dans la colonne de gauche.
- Un lien `perokado.com/recherche?q=frigo` peut être partagé (WhatsApp, Facebook) :
  il ouvre directement les résultats.
- Si vraiment rien ne correspond, un bouton **WhatsApp** pré-rempli avec sa recherche
  permet de commander l'article.

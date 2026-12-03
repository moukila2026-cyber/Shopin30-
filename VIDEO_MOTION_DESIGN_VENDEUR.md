# 🎬 PÈROKADÔ — Séquence de prompts vidéo (motion design)
### « Comment un commerçant vend son article sur Pèrôkadô » — expliqué comme à un enfant de 10 ans

> Chaque scène correspond à un écran **réel** du site (vérifié le 29/11/2026) :
> `/vendeur` → création de boutique → publication d'un article → fiche publique
> « Vendu par … » → commande client payée par Jèko → suivi des gains (10 % ajoutés au prix affiché)
> → reversement sur le numéro Wave. Rien d'inventé : tu peux filmer tes propres
> écrans et les utiliser comme images de référence.

---

## 1. Fiche technique (à régler une fois dans ton outil)

| Réglage | Valeur |
|---|---|
| Format | **9:16 vertical** (1080×1920) pour WhatsApp Status, TikTok, Reels, Facebook |
| Variante | 16:9 (1920×1080) pour YouTube — mêmes prompts, ajoute `wide 16:9 composition` |
| Durée par scène | 5 à 7 secondes |
| Durée totale | **≈ 70 secondes** (12 scènes) — coupe à 30 s avec la sélection §6 |
| Images/seconde | 24 ou 30 |
| Style | Motion design 2D « flat », vectoriel, propre, lisible sur téléphone |
| Langue des textes | Français simple (phrases de 3 à 6 mots) |

### Palette officielle Pèrôkadô (à coller dans chaque prompt)
```
colors: deep navy #131921, warm amber orange #FF9900, white #FFFFFF,
light grey background #EAEDED, success green #12A150, soft shadows,
Amazon-like e-commerce UI, rounded corners 12px
```

### ⚠️ Règle d'or (très important)
Les générateurs vidéo **écrivent mal le texte**. Demande donc des écrans
**stylisés sans texte lisible** (`no readable text, blurred placeholder text,
abstract UI lines`) et **ajoute les vrais mots au montage** (CapCut, Premiere,
InShot) avec les « textes à incruster » de chaque scène ci-dessous. Tu obtiens
un rendu net, sans fautes, et modifiable.

---

## 2. Prompt « style global » (à réutiliser en préfixe de chaque scène)

**FR**
```
Motion design 2D plat et vectoriel, style dessin animé moderne très lisible,
boutique en ligne africaine (Côte d'Ivoire). Palette : bleu nuit #131921,
orange #FF9900, blanc, fond gris clair #EAEDED. Interfaces aux coins arrondis,
ombres douces, icônes simples au trait. Mouvements de caméra lents et fluides
(zoom avant doux, glissement latéral), animations « pop » des éléments,
particules légères. Lumière chaude de fin de journée. Aucun texte lisible,
pas de lettres déformées, pas de logo réel, pas de marque. Rendu net,
professionnel, 9:16 vertical.
```

**EN (si ton outil travaille mieux en anglais)**
```
Flat 2D vector motion design, modern cartoon style, extremely readable,
African e-commerce shop in Ivory Coast. Palette: deep navy #131921, warm amber
#FF9900, white, light grey #EAEDED background. Rounded UI cards, soft shadows,
simple line icons. Slow smooth camera moves (gentle push-in, lateral slide),
playful pop-in animations, light particles, warm late-afternoon light.
No readable text, no distorted letters, no real logos or brands.
Crisp professional render, vertical 9:16.
```

### Personnage récurrent (pour garder le même vendeur d'une scène à l'autre)
```
Aminata, cheerful West-African woman shopkeeper in her early 30s, warm brown
skin, short natural hair, bright orange headwrap, simple white blouse, big
friendly smile, flat cartoon vector style, thick clean outlines, no text.
Same character in every shot, same outfit, same colors.
```
> Astuce continuité : génère d'abord **une image fixe** d'Aminata (prompt
> ci-dessus), puis utilise-la comme **image de référence** pour chaque scène
> (`image-to-video` / `reference image`). C'est le seul moyen fiable d'avoir le
> même visage partout.

---

## 3. Les 12 scènes (copier-coller scène par scène)

Chaque bloc contient : le **prompt vidéo**, le **texte à incruster** au montage,
la **voix off** (français simple) et la **durée**.

---

### 🎬 Scène 1 — Le problème (5 s)
**Prompt vidéo**
```
[style global] + [Aminata] Assise derrière un petit étal de marché en bois
(mèches, sacs à main, téléphones), elle regarde son téléphone avec un air
découragé. Autour d'elle, des icônes de panneaux publicitaires et des billets
s'envolent en fumée. Camera : lent zoom avant sur son visage. Ambiance :
couleurs un peu ternes au début. Pas de texte lisible.
```
**Texte à incruster** : `Tu paies la pub… et tu ne vends pas ?`
**Voix off** : « Voilà Aminata. Elle paie des publicités chaque semaine… mais ses articles ne se vendent pas. »

---

### 🎬 Scène 2 — La découverte (5 s)
**Prompt vidéo**
```
[style global] Un smartphone géant au centre, l'écran s'allume avec une
boutique en ligne colorée (grille de produits, barre de recherche orange).
Le visage d'Aminata apparaît derrière, yeux qui brillent, sourire. Petites
étoiles et particules orange. Camera : le téléphone pivote légèrement vers
elle. Pas de texte lisible, juste des blocs d'interface abstraits.
```
**Texte à incruster** : `PEROKADO.com`
**Voix off** : « Un jour, elle découvre Pèrôkadô : une boutique en ligne pour vendre à Daloa et partout en Côte d'Ivoire. »

---

### 🎬 Scène 3 — Le bouton « Espace vendeur » (6 s) ⭐ écran réel
**Prompt vidéo**
```
[style global] Gros plan sur le haut d'un écran de site e-commerce : barre
sombre, loupe de recherche, puis trois icônes alignées en haut à droite —
un petit magasin (boutique), un cœur, un panier. Un doigt cartoon clique sur
l'icône « magasin », qui grossit et pulse en orange. Flèche orange qui pointe
l'icône du milieu. Camera : zoom très doux vers les icônes. Pas de texte.
```
**Texte à incruster** : `1. En haut à droite → « Espace vendeur »` (avec une flèche)
**Voix off** : « Étape 1 : sur Pèrôkadô, elle clique sur le bouton Espace vendeur, en haut à droite, juste avant le panier. »

---

### 🎬 Scène 4 — Créer sa boutique (7 s) ⭐ écran réel `/vendeur`
**Prompt vidéo**
```
[style global] Un formulaire cartoon apparaît en pop-up sur fond bleu nuit :
quatre champs vides (lignes abstraites) avec de petites icônes — une
boutique, un visage, un téléphone, un cadenas. Une main cartoon remplit les
champs, chaque champ validé passe au vert avec un petit « check ». À droite,
un badge orange rond avec un symbole de pourcentage stylisé et une petite main qui reçoit des pièces (formes, pas de texte).
Camera : léger travelling latéral. Pas de texte lisible.
```
**Texte à incruster** :
`2. Je crée ma boutique` · `Nom de la boutique` · `Mon numéro` · `Mot de passe` · `C'est gratuit`
**Voix off** : « Étape 2 : elle crée sa boutique. Le nom, son numéro, un mot de passe. C'est gratuit, ça prend une minute. »

---

### 🎬 Scène 5 — Publier l'article (7 s) ⭐ écran réel
**Prompt vidéo**
```
[style global] Une fiche produit cartoon en cours de remplissage : une photo
de sac à main qui se dépose dans un cadre, une étiquette de prix orange qui
tombe avec un petit rebond, un compteur de stock qui monte (3 petits cubes),
et une barre qui se remplit en vert. Confettis discrets. Camera : zoom avant
léger, puis recul pour montrer la fiche complète. Pas de texte lisible.
```
**Texte à incruster** : `3. J'ajoute mon article` · `3 vues : rouge · bleu · jaune` · `Mon prix : 25 000 F` · `Stock : 3`
**Voix off** : « Étape 3 : elle ajoute son article. Trois photos pour trois couleurs, le prix qu'elle veut, la quantité. Et elle publie. »

---

### 🎬 Scène 6 — La règle des 10 % ajoutés (8 s) ⭐ LE MESSAGE CLÉ
**Prompt vidéo**
```
[style global] Animation pédagogique très claire : au centre, un gros bloc orange intact qui
représente le prix du vendeur. Un petit morceau orange plus clair vient se
coller AU-DESSUS du bloc, comme un étage ajouté à une maison, et l'ensemble
grandit : c'est le prix affiché sur le site. Puis le bloc du bas, celui du
vendeur, se détache et tombe entier dans une main cartoon puis dans une poche,
sans qu'aucun morceau n'en soit retiré. Le petit étage ajouté, lui, part vers
une petite icône de boutique en ligne. Compteurs animés style tableau. Couleurs
orange et vert. Camera : fixe, légère pulsation à chaque étape. Pas de texte
lisible, uniquement des formes et pourcentages stylisés.
```
**Texte à incruster** (à afficher en grand, animé) :
`Tu annonces : 25 000 F` → `Le site affiche : 25 000 F + 10 % = 27 500 F` → `TOI TU REÇOIS : 25 000 F`
**Voix off** : « Voilà la règle : c'est elle qui fixe son prix. Pèrôkadô ajoute 10 % au prix affiché sur le site, jamais sur ce qu'elle touche. Elle annonce 25 000 francs, le client voit 27 500 francs, et elle reçoit ses 25 000 francs en entier. Pas d'abonnement. Pas de frais cachés. »

---

### 🎬 Scène 7 — L'article visible par toute la ville (6 s) ⭐ écrans réels
**Prompt vidéo**
```
[style global] Trois téléphones en éventail qui s'allument un par un : une
grille de produits, une page « boutique » avec une petite enseigne, et une
fiche produit avec un badge « vendeur partenaire » orange. Une carte stylisée
de la Côte d'Ivoire en fond avec des points lumineux qui s'allument sur
plusieurs villes. Camera : travelling arrière pour montrer les trois écrans.
Pas de texte lisible.
```
**Texte à incruster** : `Ton article est en ligne` · `Visible à Daloa, Issia, Vavoua, Bouaflé, Gagnoa…`
**Voix off** : « Son article est maintenant visible par tout le monde, à Daloa et dans toute la Côte d'Ivoire. »

---

### 🎬 Scène 8 — Le client commande et paie par Jèko (7 s) ⭐ écran réel
**Prompt vidéo**
```
[style global] Un client cartoon avec son téléphone : il touche un bouton
orange, une animation de paiement mobile money apparaît (onde bleue, cadenas
qui se ferme, coche verte), puis un petit ticket de commande avec un code QR
carré sort de l'écran en volant. Camera : zoom sur le téléphone puis sur le QR
code. Pas de texte lisible.
```
**Texte à incruster** : `Le client paie avec Jèko` · `Numéro de commande : PKD-XXXXXX`
**Voix off** : « Un client commande et paie avec Jèko. Aminata reçoit la commande tout de suite. »

---

### 🎬 Scène 9 — Elle prépare le colis (6 s) ⭐ écran réel « Commandes »
**Prompt vidéo**
```
[style global] Aminata souriante, téléphone en main affichant une liste de
commandes (cartes abstraites avec une icône de personne, une maison, une
heure). Elle met un article dans un carton, ferme le carton avec du ruban
orange, colle une étiquette. Petits cœurs et étoiles. Camera : plan large
puis gros plan sur le carton. Pas de texte lisible.
```
**Texte à incruster** : `4. Je vois la commande` · `Nom du client` · `Quartier` · `Je dépose le colis sous 12 h`
**Voix off** : « Étape 4 : dans son espace vendeur, elle voit le nom du client et son quartier. Elle prépare le colis et le dépose chez Pèrôkadô dans les douze heures qui suivent la commande. »

---

### 🎬 Scène 10 — Pèrôkadô livre (5 s) ⭐ écran réel
**Prompt vidéo**
```
[style global] Un livreur cartoon en moto ou tricycle avec un carton, il
traverse une rue animée (palmiers, marché, soleil). À l'arrivée, le client
ouvre le colis, pouce en l'air, coche verte animée. Une jauge de suivi passe
par 4 étapes lumineuses. Camera : travelling latéral suivant la moto. Pas de
texte lisible.
```
**Texte à incruster** : `Pèrôkadô livre pour toi` · `Vérifié → Préparé → En route → Livré`
**Voix off** : « C'est Pèrôkadô qui livre. Le client suit son colis avec son code QR. »

---

### 🎬 Scène 11 — L'argent arrive (7 s) ⭐ écran réel « Mes gains »
**Prompt vidéo**
```
[style global] Un tableau de gains cartoon : deux lignes — le prix fixé par la vendeuse, puis le même montant reversé en entier et devenu vert, puis
un téléphone mobile money qui vibre avec une notification de réception
d'argent, des pièces qui tombent en pluie légère. Aminata lève les bras,
sourire. Camera : zoom sur le téléphone qui vibre. Pas de texte lisible.
```
**Texte à incruster** : `5. Mes gains` · `Mon prix : 60 000 F` · `Ce que je reçois : 60 000 F` · `Payé sur mon numéro Wave`
**Voix off** : « Étape 5 : dès que Pèrôkadô a confirmé le paiement Jèko du client et le colis, il valide et envoie son argent sur le numéro Wave qu'elle a enregistré. Elle voit exactement ce qu'elle reçoit. »

---

### 🎬 Scène 12 — Appel à l'action (7 s)
**Prompt vidéo**
```
[style global] Aminata debout devant son étal maintenant rempli et lumineux,
elle fait signe de la main vers la caméra. Derrière elle, le grand écran du
site avec le bouton orange en haut à droite qui pulse, et une petite icône
WhatsApp verte. Confettis orange, lumière chaude, ambiance de réussite.
Camera : léger recul puis arrêt net sur le bouton qui pulse. Pas de texte
lisible.
```
**Texte à incruster** :
`Vends sur PEROKADO` · `Tu fixes ton prix — tu le reçois en entier` · `Espace vendeur : perokado.com/vendeur` · `WhatsApp : 05 01 30 33 43`
**Voix off** : « Toi aussi, vends sur Pèrôkadô. Tu fixes ton prix et tu le reçois en entier. Clique sur Espace vendeur et crée ta boutique maintenant. »

---

## 4. Narration complète (à coller dans un générateur de voix)

> Voix conseillée : femme ivoirienne, ton chaleureux, débit lent, comme une
> grande sœur qui explique. Environ 70 secondes.

```
Voilà Aminata. Elle paie des publicités chaque semaine, mais ses articles ne se vendent pas.
Un jour, elle découvre Pèrôkadô : une boutique en ligne pour vendre à Daloa et partout en Côte d'Ivoire.
Étape 1 : sur Pèrôkadô, elle clique sur le bouton Espace vendeur, en haut à droite, juste avant le panier.
Étape 2 : elle crée sa boutique. Le nom, son numéro, un mot de passe. C'est gratuit, ça prend une minute.
Étape 3 : elle ajoute son article. Trois photos pour trois couleurs, le prix qu'elle veut, la quantité. Et elle publie.
Voilà la règle : c'est elle qui fixe son prix. Pèrôkadô ajoute 10 % au prix affiché sur le site, jamais sur ce qu'elle touche. Elle annonce 25 000 francs, le client voit 27 500 francs, et elle reçoit ses 25 000 francs en entier. Pas d'abonnement. Pas de frais cachés.
Son article est maintenant visible par tout le monde, à Daloa et dans toute la Côte d'Ivoire.
Un client commande et paie avec Jèko. Aminata reçoit la commande tout de suite.
Étape 4 : dans son espace vendeur, elle voit le nom du client et son quartier. Elle prépare le colis et le dépose chez Pèrôkadô dans les douze heures qui suivent la commande.
C'est Pèrôkadô qui livre. Le client suit son colis avec son code QR.
Étape 5 : dès que Pèrôkadô a confirmé le paiement Jèko du client et le colis, il valide et envoie son argent sur le numéro Wave qu'elle a enregistré. Elle voit exactement ce qu'elle reçoit.
Toi aussi, vends sur Pèrôkadô. Tu fixes ton prix et tu le reçois en entier. Clique sur Espace vendeur et crée ta boutique maintenant.
```

---

## 5. Prompts négatifs (à mettre dans le champ « à éviter »)

```
text, letters, words, subtitles, watermark, logo, brand names, distorted hands,
extra fingers, ugly faces, morphing face, low quality, blurry, jpeg artifacts,
3d render, photorealistic, dark gloomy colors, violence, nudity, cluttered
background, too many elements, flickering, jittery motion, realistic children
```
> En français : `texte, lettres, mots, filigrane, logo, marque, mains
> déformées, doigts en trop, visages qui se déforment, basse qualité, flou,
> rendu 3D, photoréalisme, couleurs sombres, fouillis, scintillement`.

---

## 6. Version courte 30 secondes (pour WhatsApp Status / pub payante)

Garde uniquement : **scène 1** (3 s) → **scène 3** (4 s) → **scène 4** (5 s) →
**scène 6** (9 s, le message « tu fixes ton prix ») → **scène 11** (5 s) → **scène 12** (4 s).

Phrase d'accroche à afficher dès la première seconde :
`Arrête de payer la pub. Vends ici : tu fixes ton prix et tu le reçois en entier.`

---

## 7. Assemblage (méthode simple)

1. **Génère l'image fixe d'Aminata** (prompt §2 « personnage récurrent ») — sers-t'en comme référence pour toutes les scènes.
2. **Génère les 12 vidéos** une par une, en préfixant chaque prompt par le « style global ».
3. **Importe dans CapCut** (gratuit, sur téléphone) : 9:16, 1080×1920.
4. **Ajoute les textes** de la colonne « Texte à incruster » — grosse police blanche, contour noir ou fond orange, 2 lignes maximum.
5. **Ajoute la voix off** du §4 (ton téléphone ou un générateur de voix).
6. **Musique** : afro-pop instrumental douce, volume à 15–20 % sous la voix.
7. **Sous-titres automatiques** activés (80 % des gens regardent sans le son).
8. **Export** 1080×1920, 30 fps, puis publie sur WhatsApp Status, Facebook, TikTok — avec le lien `perokado.com/vendeur` en description.

### Si ton outil accepte tes propres captures d'écran
Le meilleur rendu « preuve que ça marche » : enregistre ton écran en train de
faire le vrai parcours (`/vendeur` → créer la boutique → publier l'article →
voir la commande), puis fais **image-to-video** sur ces captures avec le prompt
`smooth slow zoom-in on this mobile app screen, subtle UI animation, orange
highlight pulse on the tapped button, no text changes`. Tu mélanges ensuite :
capsures réelles pour les étapes, dessin animé pour l'émotion (scènes 1, 2, 12).

---

## 8. Cohérence avec le site (anti-fausse promesse)

Tout ce que la vidéo affirme est **exact et vérifié** sur perokado.com :

| Promesse de la vidéo | Réalité du site |
|---|---|
| Bouton « Espace vendeur » en haut à droite, avant le panier | `perokado.com/vendeur` — bouton présent sur ordinateur et mobile |
| Inscription gratuite en 1 minute | Nom de boutique + numéro + mot de passe, boutique active immédiatement ; le numéro Wave de reversement se renseigne dans le profil |
| Tu fixes ton prix, Pèrôkadô ajoute 10 % au prix affiché | 10 % par défaut (`MARKETPLACE_COMMISSION_BPS = 1000`), négociable de 0 à 50 %, jamais déduits du prix du vendeur |
| 25 000 F annoncés → 27 500 F affichés → 25 000 F reversés | Calcul exact du serveur, commission arrondie au franc supérieur |
| Le client paie par Jèko | Checkout Jèko confirmé côté serveur, suivi par code QR |
| Elle voit le client, le quartier et le délai de dépôt du colis | Onglet « Commandes » : limite de dépôt affichée à **12 h** après la commande |
| L'argent arrive sur son numéro Wave | Onglet « Mes gains » : reversement validé par Pèrôkadô **une fois l'argent du client reçu ET le colis reçu**, puis envoyé sur le numéro Wave enregistré |
| Visible à Daloa et dans toute la Côte d'Ivoire | 8 villes desservies : Daloa, Issia, Vavoua, Zoukougbeu, Bouaflé, Sinfra, Gagnoa, Soubré |

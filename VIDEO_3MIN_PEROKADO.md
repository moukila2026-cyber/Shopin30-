# PEROKADO — Vidéo full motion « Tout, de A à Z »

**Acheter en 5 étapes · Vendre en 6 étapes · 2 min 54**

Document de production du film livré dans `video-perokado/`. Il contient le
découpage timecodé, le script de la voix off, les choix de réalisation, la
procédure pour régénérer ou modifier le film, et la checklist de diffusion.

---

## 1. Ce qui est livré

| Fichier | Format | Usage |
|---|---|---|
| `video-perokado/PEROKADO-3min-FULLMOTION-1080x1920.mp4` | 1080×1920 (9:16), 30 i/s, H.264 + AAC 192 kbps, 2 min 54 | **Version principale** : TikTok, Reels, Shorts, statuts WhatsApp, Facebook mobile |
| `video-perokado/PEROKADO-3min-FULLMOTION-1920x1080.mp4` | 1920×1080 (16:9), 30 i/s, H.264 + AAC | YouTube, Facebook desktop, site web, écran en boutique |
| `video-perokado/couverture.jpg` | 1080×1920 | Miniature / couverture |
| `video-perokado/sous-titres-fr.srt` | SRT | Sous-titres à importer sur YouTube / Facebook |
| `video-assets/motion/` | sources | Le moteur de rendu vectoriel (`core.py`, `scenes.py`, `render.py`) |
| `build/audio.json`, `build/mix.wav` | audio | Voix off + musique, découpées en 4 blocs |
| `VIDEO_3MIN_PEROKADO.md` | ce document | Script + production + diffusion |

**Tout est du motion design vectoriel**, dessiné image par image par le code :
formes, icônes, interfaces, curseurs, cartes et typographie sont générés en
Python (Pillow) à 30 images par seconde. Le film ne contient **aucune photo**,
**aucune capture d'écran** et **aucun visuel généré par IA** : uniquement des
aplats, des traits, des dégradés et du texte, animés.

> Les anciens fichiers `PEROKADO-3min-1080x1920.mp4` et
> `PEROKADO-3min-1920x1080.mp4` (montage photo + captures) restent dans le
> dossier pour comparaison, mais ne sont plus la version à publier.

---

## 2. Structure

| Partie | TC | Contenu |
|---|---|---|
| Ouverture | 0:00 → 0:31 | Marque, promesse, livraison, annonce du plan |
| **PARTIE 1 — ACHETER** | 0:31 → 1:27 | Recherche → fiche produit → coordonnées → frais + total → paiement mobile → suivi |
| **PARTIE 2 — VENDRE** | 1:27 → 2:31 | Bouton Vendre → boutique → publication → prix → commission 10 % → colis 12 h → reversement Wave |
| Conversion | 2:31 → 2:54 | Preuves, appel à l'action, WhatsApp, URL |

Le film est pensé pour être regardé **sans le son** (chaque étape est écrite à
l'écran, avec son numéro) et **sans l'image** (la voix off raconte le parcours
complet). Les quatre groupes de la voix off sont séparés par 1,2 s de respiration
musicale, ce qui donne au montage ses quatre mouvements.

---

## 3. Découpage timecodé

> TC = début du plan. Chaque plan dure ce que dure la phrase correspondante.

### Ouverture

| # | TC | Durée | À l'écran | Ce que ça explique | Animation |
|---|---|---|---|---|---|
| 1 | 0:00 | 3,6 s | La boutique en ligne de Daloa | La marque et le territoire | Logo dessiné, titre en montée, arc ambre qui se trace, URL en fondu |
| 2 | 0:03 | 10,8 s | Tout ce qu'il vous faut | Les 6 rayons du catalogue | Vignettes rayon qui tombent en cascade, compteur « 0 → 1 240 articles » |
| 3 | 0:14 | 9,0 s | On livre chez vous | Les 3 zones de livraison | Carte de Daloa dessinée (rues, pâtés de maisons), tracé pointillé ambre, scooter qui avance, pastilles de zones |
| 4 | 0:23 | 7,6 s | Tout, de A à Z | Le plan de la vidéo | Deux cartes 01 ACHETER / 02 VENDRE qui se posent, liaison animée |

### Partie 1 — Acheter

| # | TC | Durée | À l'écran | Ce que ça explique | Animation |
|---|---|---|---|---|---|
| 5 | 0:31 | 3,6 s | Comment acheter | Annonce des 5 étapes | Titre + 5 pastilles qui s'allument l'une après l'autre, éventail de fiches |
| 6 | 0:34 | 5,6 s | Étape 1/5 — Trouvez l'article | Chercher ou choisir un rayon | Téléphone, barre de recherche, mot tapé lettre par lettre, rayons qui s'affichent, carte « Sélection » |
| 7 | 0:40 | 8,5 s | Étape 2/5 — Vérifiez le produit | Photos, prix, stock, panier | Fiche Air Fryer 39 900 F, badge « Prix conseillé 52 000 F », loupe sur les photos, compteur +/-, deux appuis du curseur, bouton « Voir le panier (2) » |
| 8 | 0:49 | 8,0 s | Étape 3/5 — Remplissez vos infos | Nom, téléphone, ville, quartier, repère | 5 champs remplis un par un avec coche verte, carte récap « Votre commande · 41 900 F » |
| 9 | 0:57 | 10,4 s | Étape 4/5 — Des frais clairs | Les frais de livraison, sans surprise | Trois lignes Daloa 1 000 F / périphérie 1 500 F / expédition 2 000 F qui se cochent, ticket de caisse dont les montants défilent jusqu'à 40 900 F |
| 10 | 1:07 | 9,1 s | Étape 5/5 — Payez en mobile money | Le paiement sur téléphone | Total 40 900 F, 5 pastilles opérateurs, carte « Confirmez sur votre téléphone » en 3 temps, curseur qui valide |
| 11 | 1:16 | 10,7 s | Après la commande — Suivez votre colis | Référence + QR, suivi en direct | Carte référence `PKD-8K4M2X`, QR qui se dessine, timeline 4 états qui se remplit, bandeau vert « En cours de livraison » |

### Partie 2 — Vendre

| # | TC | Durée | À l'écran | Ce que ça explique | Animation |
|---|---|---|---|---|---|
| 12 | 1:27 | 5,0 s | Comment vendre | Annonce des 6 étapes | Titre vert, 6 pastilles, éventail de cartes vendeur |
| 13 | 1:32 | 3,4 s | Étape 1/6 — Cliquez sur Vendre | Où se trouve le bouton | En-tête du site, bouton Vendre mis en avant, curseur qui clique, carte « Espace vendeur » |
| 14 | 1:35 | 9,8 s | Étape 2/6 — Créez votre boutique | Inscription gratuite en 30 s | Onglets, 4 champs remplis, bouton « Créer ma boutique » actionné, carte aperçu « Aya Fashion · En ligne » |
| 15 | 1:45 | 10,4 s | Étape 3/6 — Publiez votre article | Nom, prix, stock, description, 3 photos | Formulaire qui se remplit, 3 vignettes photo, bouton Publier, carte qui rejoint le catalogue |
| 16 | 1:55 | 4,4 s | Étape 4/6 — Vous fixez votre prix | Le vendeur choisit ce qu'il reçoit | Grand champ 25 000 F, curseur de prix, mention « 10 % ajoutés au-dessus » |
| 17 | 2:00 | 13,1 s | La commission de 10 % | Le calcul, sans ambiguïté | Barre verte « Vous 25 000 F » + segment ambre « +2 500 F », total client 27 500 F, deux cartes « Vous recevez 25 000 F » / « PEROKADO 2 500 F », exemple 10 ventes = 250 000 F |
| 18 | 2:13 | 9,2 s | Étape 5/6 — Préparez le colis | Le dépôt sous 12 h | Notification de commande, carton qui se ferme avec étiquette `PKD-8K4M2X`, anneau « 12 h », trajet dépôt → livraison → paiement |
| 19 | 2:22 | 9,1 s | Étape 6/6 — Votre argent, sur Wave | Le reversement | Tableau de bord vendeur, pièces qui tombent dans la carte Wave, compteur qui monte à 225 000 F, tampon « REVERSÉ » |

### Conversion

| # | TC | Durée | À l'écran | Ce que ça explique | Animation |
|---|---|---|---|---|---|
| 20 | 2:31 | 8,5 s | Achetez en confiance | Les 4 preuves | 4 tuiles crème qui se cochent (prix affichés, paiement sécurisé, colis suivi, support WhatsApp), bandeau Daloa, 3 chiffres clés |
| 21 | 2:40 | 6,7 s | Passez à l'action | Où aller, quoi cliquer | Fond ambre, boutons ACHETER / VENDRE, curseur qui choisit ACHETER, carte `perokado.com` avec QR |
| 22 | 2:46 | 7,8 s | Commandez en ligne, on livre chez vous | La signature | Logo, titre, Daloa · Côte d'Ivoire, carte WhatsApp `+225 05 01 30 33 43`, URL, CTA |

---

## 4. Voix off intégrale

> Voix féminine, ton chaleureux et direct, débit soutenu (environ 170 mots/minute).
> Le texte ci-dessous est exactement celui qui est prononcé ; il peut être
> réenregistré par une voix humaine sans changer le montage (même durée cible :
> 2 min 51 de parole, 3 s de respiration à la fin). Pour une nouvelle voix :
> remplacer les 4 blocs dans `build/`, relancer `video-assets/make_audio.py`,
> puis le rendu.

**Ouverture**
> Bienvenue chez Pèrôkadô, la boutique en ligne de Daloa. Ici, vous trouvez tout ce
> dont votre maison, votre chantier ou votre boutique a besoin : électroménager,
> quincaillerie, outillage, motos, mode, beauté et cadeaux. Commandez depuis votre
> téléphone, sans vous déplacer, et faites-vous livrer à Daloa, en périphérie, ou
> expédier partout en Côte d'Ivoire. Dans cette vidéo, je vous montre tout, de A à Z :
> comment acheter, puis comment vendre, étape par étape.

**Acheter**
> Pour acheter, c'est simple. Première étape : ouvrez perokado point com. Tapez le
> nom de l'article dans la barre de recherche, ou choisissez un rayon. Deuxième
> étape : ouvrez la fiche du produit. Regardez les photos, le prix et le stock.
> Choisissez la quantité, puis ajoutez au panier. Troisième étape : passez la
> commande. Indiquez votre nom, votre numéro de téléphone, votre ville, votre
> quartier, et un repère pour le livreur. Quatrième étape : vérifiez le total. Les
> frais de livraison sont affichés clairement : mille francs à Daloa commune, mille
> cinq cents en périphérie, deux mille en expédition. Vous êtes ensuite redirigé
> vers la page de paiement sécurisée. Choisissez Wave, Orange Money, MTN, Moov ou
> Djamo, puis validez sur votre téléphone. Cinquième étape : votre commande reçoit
> une référence unique et un code QR. Scannez-le à tout moment pour suivre votre
> colis en direct, jusqu'à la livraison.

**Vendre**
> Et si vous êtes commerçant, vous pouvez vendre sur Pèrôkadô, gratuitement.
> Première étape : en haut du site, cliquez sur Vendre. Deuxième étape : cliquez
> sur Créer ma boutique. Remplissez le nom de votre boutique, votre nom, votre
> téléphone et votre mot de passe. Votre espace est prêt immédiatement. Troisième
> étape : publiez un article. Donnez son nom, son prix, son stock, une description
> et jusqu'à trois photos. Votre article apparaît dans le catalogue, avec la mention
> Vendu par votre boutique. Quatrième étape : la commission. Vous fixez le prix que
> vous voulez recevoir. Pèrôkadô ajoute sa commission de dix pour cent au-dessus.
> Par exemple, si vous mettez vingt-cinq mille francs, le client voit vingt-sept
> mille cinq cents. Vous, vous recevez vos vingt-cinq mille francs, au franc près.
> Cinquième étape : quand un client commande, vous préparez le colis et vous le
> déposez sous douze heures. Pèrôkadô s'occupe de la livraison et de l'encaissement.
> Sixième étape : votre argent vous est reversé sur votre numéro Wave, dès que le
> paiement et la livraison sont validés. Vous suivez tout dans votre espace vendeur.

**Conversion**
> Chez Pèrôkadô, les prix sont clairs, le paiement est sécurisé, chaque colis est
> suivi par code QR, et le service client vous répond sur WhatsApp. Alors n'attendez
> plus. Pour acheter, rendez-vous sur perokado point com. Pour vendre, cliquez sur
> Vendre. Pèrôkadô : commandez en ligne, on livre chez vous, à Daloa et dans tout le
> pays.

---

## 5. Choix de réalisation

- **Format** : 9:16 d'abord (90 % du trafic à Daloa vient du téléphone), 16:9
  ensuite, par composition du cadre vertical sur un fond flou assombri.
- **Palette** : marine `#131921` / `#0B121C`, ambre `#FF9900`, crème `#F7F4EF`,
  vert `#12A150`, blanc. Le vert marque le vendeur, l'ambre l'achat et l'action.
- **Typographie** : Poppins (Bold pour les titres, SemiBold pour les étapes,
  Regular pour les explications) — la même famille que le site. Licence OFL,
  usage commercial autorisé. Les TTF sont dans `video-assets/fonts/`.
- **Motion design** : tout est vectoriel et animé image par image — entrées en
  fondu + montée, tracés progressifs, compteurs, curseur unique qui se déplace et
  clique, frappes au clavier lettre par lettre, confettis, tampons. Aucun zoom
  Ken Burns, aucune photo : uniquement des formes dessinées.
- **Rythme** : 22 plans, un plan par phrase. Une barre de progression discrète en
  bas à droite rappelle où l'on en est ; un liseré ambre balaie l'écran entre deux
  plans (0,2 s), et le film s'ouvre et se ferme en fondu.
- **Lisibilité** : titres ≥ 46 px, textes ≥ 20 px, contrastes vérifiés sur les
  quatre fonds (marine, crème, ambre). Chaque étape porte son badge `ÉTAPE n/5` ou
  `ÉTAPE n/6`, repris tel quel dans les extraits.
- **Musique** : piste originale générée pour la vidéo (nappe Fmaj7 – Cmaj7 – G –
  Am7, arpège, basse, percussion discrète à 96 BPM), mixée à −26 dB sous la voix
  avec ducking automatique. Aucun problème de droits.
- **Sous-titres** : SRT fourni, 22 blocs calés sur les plans ; à importer tel quel
  sur YouTube et Facebook (ne pas laisser l'auto-génération, qui écorche
  « Pèrôkadô », « Djamo » et les montants).

---

## 6. Régénérer ou modifier la vidéo

Tout le film est du code, dans `video-assets/motion/` (Python 3 + Pillow +
`imageio-ffmpeg`).

```
video-assets/motion/
├── core.py     # moteur : formes, 20 icônes, fonds, UI (téléphone, curseur, boutons, champs)
├── scenes.py   # les 22 scènes + helpers (typed, caret, tap, confetti, cat_art…)
└── render.py   # timeline depuis build/audio.json, aperçus PNG, encodage ffmpeg + mix.wav
```

```bash
python3 -m pip install --break-system-packages pillow imageio-ffmpeg

# 1) vérifier des instants précis (PNG dans /tmp/motion/)
python3 video-assets/motion/render.py preview 2 40 82 120 171

# 2) rendre un extrait (utile pour les formats courts)
python3 video-assets/motion/render.py partial 34 90 /tmp/achat.mp4

# 3) rendu complet 9:16 (~1 min 40 de calcul, 5220 images)
python3 video-assets/motion/render.py
```

**Changer un texte** : la scène correspondante dans `scenes.py` (une fonction par
plan : `s01`…`s22`), puis relancer le rendu. Les textes de la voix off se changent
dans `build/` + `make_audio.py`.

**Changer un rythme** : les poids de chaque scène sont dans `SECTIONS` (début de
`render.py`) ; la durée totale reste calée sur `build/audio.json`, donc le montage
se recale tout seul si la voix change.

**Version 16:9** : composée depuis le master 9:16 (fond flou assombri + cadre
vertical centré + deux filets ambre) :

```bash
python3 - <<'PY'
import imageio_ffmpeg, subprocess
FF = imageio_ffmpeg.get_ffmpeg_exe()
fc = ("[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
      "gblur=sigma=50,eq=brightness=-0.34:saturation=0.55,vignette=angle=PI/4.5[bg];"
      "[0:v]scale=-2:1080[fg];"
      "[bg][fg]overlay=(W-w)/2:0:format=auto,"
      "drawbox=x=655:y=0:w=2:h=1080:color=0xFF9900@0.35:t=fill,"
      "drawbox=x=1263:y=0:w=2:h=1080:color=0xFF9900@0.35:t=fill[v]")
subprocess.run([FF, "-y", "-i", "video-perokado/PEROKADO-3min-FULLMOTION-1080x1920.mp4",
                "-filter_complex", fc, "-map", "[v]", "-map", "0:a",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart",
                "video-perokado/PEROKADO-3min-FULLMOTION-1920x1080.mp4"])
PY
```

**Couverture** : extraire une image du master

```bash
python3 - <<'PY'
import imageio_ffmpeg, subprocess
FF = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([FF, "-y", "-ss", "171", "-i",
                "video-perokado/PEROKADO-3min-FULLMOTION-1080x1920.mp4",
                "-frames:v", "1", "video-perokado/couverture.jpg"])
PY
```

---

## 7. Diffusion : transformer les vues en commandes

Le film se termine sur une action unique et claire. Pour qu'il convertisse :

1. **Publier d'abord en 9:16** sur TikTok, Facebook Reels, Instagram Reels,
   YouTube Shorts et en statut WhatsApp. Même fichier partout.
2. **Titre + première ligne** : « Comment acheter et vendre sur Pèrôkadô — tout,
   étape par étape ». La promesse est dans les 3 premières secondes.
3. **Lien en bio / premier commentaire** : `perokado.com`. Sur TikTok, ajouter le
   lien dès que le compte est éligible ; sinon, épingler un commentaire avec l'URL.
4. **Épingler les 3 commentaires utiles** : « Livraison Daloa 1 000 F », « Vendre =
   gratuit, 10 % de commission », « WhatsApp +225 05 01 30 33 43 ».
5. **Découper en 6 extraits** de 20 à 40 s (un par étape) avec
   `render.py partial <début> <fin> <fichier>` : chaque extrait garde son badge
   d'étape et se termine par le CTA.
6. **Version 16:9** : YouTube (description avec les timecodes ci-dessus) et
   Facebook. Sur le site, l'intégrer en haut de la page « Comment commander et
   payer ».
7. **Relayer par les vendeurs** : envoyer le MP4 + 3 phrases prêtes à publier aux
   boutiques partenaires (voir `PLAN_NOTORIETE_DALOA.md`).
8. **Mesurer** : clics vers `perokado.com` (UTM `?utm_source=tiktok&utm_medium=video`),
   commandes créées, inscriptions vendeurs. Refaire un montage avec les chiffres
   réels au bout de 30 jours.

---

## 8. Checklist avant chaque publication

- [ ] Le téléphone affiché est bien **+225 05 01 30 33 43**.
- [ ] Les prix et frais affichés correspondent au site ce jour-là
      (Daloa 1 000 F, périphérie 1 500 F, expédition 2 000 F).
- [ ] La commission affichée est bien **10 % ajoutés au-dessus du prix vendeur**
      (25 000 F → 27 500 F client / 25 000 F vendeur).
- [ ] Les badges d'étape sont cohérents : 1/5 → 5/5 pour l'achat, 1/6 → 6/6 pour
      la vente, et « APRÈS LA COMMANDE » sur le suivi.
- [ ] `perokado.com` répond et le paiement fonctionne (test réel à 100 F).
- [ ] Les sous-titres sont importés (pas l'auto-génération).
- [ ] La vidéo est publiée en 9:16 **et** en 16:9, avec le lien en bio/commentaire.
- [ ] Le message WhatsApp de réponse est prêt (voir `PLAN_NOTORIETE_DALOA.md`).

---

## 9. Points d'attention

- **Chiffres** : les tarifs, la commission et le délai de dépôt (12 h) sont ceux du
  site au 12/12/2026. Toute modification côté serveur doit être répercutée dans le
  film (scènes 9, 17 et 18).
- **Aucune image réelle** : le film est 100 % vectoriel. C'est un choix assumé —
  il évite de montrer des écrans datés et reste net à toutes les tailles. Les
  montants et libellés restent, eux, ceux du vrai site.
- **Marques de paiement** : Wave, Orange Money, MTN, Moov et Djamo sont cités comme
  moyens de paiement acceptés, sans logo ni partenariat suggéré.
- **Mot de passe** : la scène 14 affiche un champ masqué sans nombre de caractères,
  pour rester valable après le durcissement sécurité (10 caractères minimum).
- **Ne pas promettre** de délai de livraison chiffré à l'écran : le film parle de
  « dépôt sous 12 h » pour le vendeur, ce qui est la règle du site, pas une promesse
  de livraison en 12 h.

---

## 10. Rappel sécurité (actions manuelles en attente)

Ces actions ne concernent pas la vidéo mais restent à faire côté comptes
(détail dans `SECURITE_PEROKADO.md`) :

1. Activer la **2FA** sur GitHub, Vercel, Neon, Wave/Orange/MTN/Moov et le compte
   WhatsApp Business (6 comptes).
2. Définir un `ADMIN_PASSWORD` de **16 caractères ou plus**, unique, dans Vercel.
3. Passer la chaîne Neon en **`?sslmode=verify-full`**.
4. Mettre en place une **sauvegarde testée** de la base (restauration incluse).
5. Ouvrir et fusionner la **PR `arena/ff626652-shopin30` → `main`** pour que le
   durcissement soit réellement en production (aujourd'hui `main` n'est pas patché).

---

## 11. Publication Facebook (vidéo 3 min)

> À publier avec la vidéo **9:16 en natif** (pas de lien YouTube : Facebook
> favorise les vidéos hébergées). Le texte est prêt à coller, sans markdown.

🛑 Ne commande plus à l'aveugle.

En 3 minutes, je te montre TOUT : comment acheter sur Pèrôkadô… et comment y vendre. Regarde la vidéo 👇

🛒 ACHETER, en 5 étapes
1. Tu cherches l'article (434 articles en ligne, du frigo à la perceuse)
2. Tu vérifies la photo, le prix, le stock
3. Tu donnes ton nom, ton numéro et ton quartier
4. Tu vois les frais AVANT de payer : 1 000 F à Daloa, 1 500 F en périphérie, 2 000 F en expédition
5. Tu paies avec Wave, Orange Money, MTN, Moov ou Djamo, puis tu suis ton colis avec son QR code

💰 VENDRE, en 6 étapes
• Ta boutique est gratuite et prête en 30 secondes
• Tu publies ton article avec jusqu'à 3 photos
• Tu fixes le prix que TU veux recevoir : 25 000 F, tu reçois 25 000 F. C'est Pèrôkadô qui ajoute ses 10 % au-dessus, le client voit 27 500 F
• Tu déposes le colis sous 12 h : on livre et on encaisse pour toi
• Ton argent part sur ton numéro Wave, dès que la livraison est validée

Aucun compte à créer pour acheter. Aucune avance sur ta marchandise pour vendre. Chaque colis a sa référence et son QR code.

👉 Commande maintenant sur perokado.com
📱 Pour vendre ou poser une question : WhatsApp +225 05 01 30 33 43

#Daloa #CotedIvoire #Perokado #AchatEnLigne #VendreEnLigne #Issia #Vavoua

**Premier commentaire à épingler :**

> Tu es commerçant à Daloa, Issia ou Vavoua ? Écris « VENDRE » en commentaire ou
> sur WhatsApp (https://wa.me/2250501303343) : on ouvre ta boutique aujourd'hui,
> c'est gratuit et tu gardes le prix que tu fixes.

**Version courte (statut WhatsApp / story) :**

> Acheter, c'est 5 étapes. Vendre, c'est 6 étapes. Tout est expliqué en 3 minutes
> dans cette vidéo 👇 En ligne sur perokado.com, livraison dès 1 000 F à Daloa.

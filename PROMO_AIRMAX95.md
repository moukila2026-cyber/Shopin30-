# PEROKADO — Spot produit 30 s « Nike Air Max 95 »

**Fichier vidéo :** `video-perokado/PEROKADO-AirMax95-30s-1080x1920.mp4` (9:16, 30 s)
**Version large :** `video-perokado/PEROKADO-AirMax95-30s-1920x1080.mp4` (16:9)
**Couverture :** `video-perokado/PEROKADO-AirMax95-couverture.jpg`
**Sous-titres :** `video-perokado/PEROKADO-AirMax95-sous-titres-fr.srt` (+ incrustés dans l'image)

Spot full motion design : la photo produit fournie par le commerçant est le
héros, tout le reste (fonds, typographie, formes, QR, transitions) est dessiné
image par image à 30 i/s. Pas de capture d'écran.

Audio : **voix off française masculine**, ton publicitaire direct, posée sur une
musique originale et un sound design (impacts aux changements de plan, whooshs,
ding sur le prix). La voix est **sous-titrée dans l'image** (Poppins SemiBold
sur plaque translucide) et dans le `.srt` — le spot reste lisible sans son.

---

## 0. Liens des fichiers

| Fichier | Lien |
|---|---|
| Spot 9:16 (à publier) | https://drive.google.com/file/d/1xlFuIqpJ1n2rrnqaOA3htjn9sEeTXyTv/view |
| Spot 16:9 | https://drive.google.com/file/d/1Ox6R8_3OrWEWjvxOUyRsSA974yglnoF2/view |
| Couverture | https://drive.google.com/file/d/1nVx1QcqPTjTi4psiOfaBbhJuZwS9MM6E/view |
| Sous-titres SRT | https://drive.google.com/file/d/1j7WB5MRmp-VUXEIJDClzhG1WJLWo4Fts/view |

Téléchargement direct (9:16) :
https://drive.google.com/uc?export=download&id=1xlFuIqpJ1n2rrnqaOA3htjn9sEeTXyTv

Les fichiers sont aussi dans `video-perokado/` dans le dépôt (dossier ignoré par git).

---

## 1. La fiche produit (source de vérité)

| Champ | Valeur |
|---|---|
| Produit | Nike Air Max 95 Neuve avec Carton — Pointures 40 à 45 |
| URL | https://www.perokado.com/produit/nike-air-max-95-neuve-avec-carton-pointures-40-a-45 |
| Prix | **30 000 F** |
| Stock | 10 |
| Badge | « Avec carton » |
| Catégorie | Mode (rayon Chaussures) |
| Pointures | 40, 41, 42, 43, 44, 45 — précision en note de commande |
| État | Neuve, jamais portée, carton d'origine |
| Livraison | Daloa commune 1 000 F · périphérie 1 500 F · expédition 2 000 F |
| Paiement | Wave, Orange Money, MTN, Moov, Djamo |
| Contact | WhatsApp +225 05 01 30 33 43 |

Description reprise du site :
> Nike Air Max 95 neuve livrée dans son carton d'origine, pointures disponibles du
> 40 au 45 (précisez votre pointure en note à la commande). Coussin d'air Air Max
> visible au talon et à l'avant-pied : le classique Nike des années 90, neuf et
> prêt à porter.

Le QR code du spot encode **exactement cette URL** (vérifié au décodage) : un scan
ouvre la fiche, il n'y a rien à chercher.

### ⚠️ Un point à trancher avant diffusion

La photo que tu as envoyée montre un coloris **gris / blanc / rouge** (Swoosh
rouge). Les 6 photos actuellement sur la fiche montrent le coloris **gris & vert
volt**, et la description du site parle de « vert volt ».

Deux options, au choix :

1. **Ajouter ta photo à la fiche** (recommandé) et préciser le coloris dans le
   titre/description — sinon le client scanne le QR, arrive sur la fiche et voit
   une autre couleur : c'est la première cause d'abandon et de retour.
2. **Refaire le spot avec les photos du site** : le script est paramétré, il suffit
   de remplacer `video-assets/motion/assets/airmax-95.jpg` et de relancer le rendu
   (30 s de calcul). Dis-moi si tu préfères cette version.

Tant que la fiche n'est pas mise à jour, le spot reste juste sur le produit, le
prix, le stock, les pointures et le carton — mais la couleur montrée n'est pas
celle des photos de la fiche.

---

## 1 bis. La voix off (à l'écran et dans le fichier)

Voix masculine française, débit naturel (les silences de la synthèse ont été
ramenés à 0,10 s, pas d'accélération artificielle). 9 répliques, calées sur les
plans :

| Début | Fin | Réplique (sous-titre = texte exact) |
|---|---|---|
| 0,28 | 0,94 | Elle est là. |
| 1,55 | 6,20 | La Nike Air Max 95, neuve, dans son carton d'origine. |
| 6,55 | 10,86 | Bulles d'air visibles, daim et mesh : le classique Nike, prêt à porter. |
| 10,88 | 13,17 | Pointures 40 à 45. |
| 13,35 | 16,62 | Trente mille francs. Livraison à Daloa : mille francs. |
| 16,72 | 21,29 | Vous payez avec Wave, Orange Money, MTN, Moov ou Djamo. |
| 21,45 | 23,12 | Il en reste dix. |
| 23,30 | 25,35 | Scannez le code : la fiche s'ouvre. |
| 26,40 | 29,94 | Perokado.com. Commandez en ligne, on livre chez vous. |

Sur la carte de fin (26,8 → 30 s) le sous-titre s'efface : le message y est déjà
écrit en grand, en double ce serait redondant.

Pour changer une réplique : remplacer le `.mp3` dans
`video-assets/motion/assets/vo/`, puis `python3 video-assets/motion/promo_voice.py`
(il recalcule les timings, réécrit `cues.json` et le mix), puis relancer le rendu.

---

## 2. Découpage du spot (30 s)

| TC | Durée | À l'écran | Rôle |
|---|---|---|---|
| 0:00 → 0:03 | 3,0 s | « ELLE EST LÀ. » + « NIKE AIR MAX 95 » + **30 000 F** + la paire qui monte | **Hook** : arrêter le pouce en 1 seconde |
| 0:03 → 0:06,4 | 3,4 s | Photo plein cadre, 3 badges : NEUVE · AVEC CARTON · 40 à 45 | Identification immédiate |
| 0:06,4 → 0:10,2 | 3,8 s | 3 zooms annotés : bulles d'air, mesh, daim & coutures | Preuve produit |
| 0:10,2 → 0:13,2 | 3,0 s | Règle 40 → 45 animée + 30 000 F + « stock limité : 10 paires » | Lever l'objection taille |
| 0:13,2 → 0:16,8 | 3,6 s | Compteur 30 000 F, récap panier **31 000 F** (livraison incluse), moyens de paiement, bandeau livraison | Prix transparent |
| 0:16,8 → 0:20,0 | 3,2 s | Le carton Nike + tampon « CARTON INCLUS » + paiement sécurisé | Réduire le risque |
| 0:20,0 → 0:23,2 | 3,2 s | « 10 » géant + 10 pastilles cochées | Rareté honnête (stock réel) |
| 0:23,2 → 0:26,8 | 3,6 s | **CTA** : QR vers la fiche, `perokado.com`, « Rayon Mode · Nike Air Max 95 », WhatsApp | Passer à l'acte |
| 0:26,8 → 0:30,0 | 3,2 s | Logo, « Commandez en ligne, on livre chez vous », Daloa, WhatsApp, URL | Mémorisation |

### Hooks alternatifs (si tu veux tester)

1. **« ELLE EST LÀ. »** — retenu : court, curieux, fonctionne en 1 s.
2. « 10 PAIRES. 6 POINTURES. 1 SEULE ADRESSE. » — plus factuel, bon en Reels.
3. « ARRIVAGE AIR MAX 95 — 30 000 F, CARTON INCLUS. » — bon pour un statut WhatsApp.
4. « LA 95 QUE TU CHERCHAIS EST ARRIVÉE À DALOA. » — plus local, plus direct.

Pour changer le hook : modifier `p01()` dans
`video-assets/motion/promo_airmax.py`, puis relancer le rendu.

---

## 3. Ce qui pousse à l'achat (et où c'est dit)

| Levier | Sur quoi il repose | Où dans le spot |
|---|---|---|
| **Prix affiché tout de suite** | 30 000 F, sans « à partir de » | 0:00 et 0:13 |
| **Coût total connu** | 30 000 + 1 000 de livraison = 31 000 F | 0:13 → 0:16 |
| **Preuve produit** | Photo réelle, carton d'origine, détails zoomés | 0:03 → 0:20 |
| **Objection taille levée** | 6 pointures, note de commande | 0:10 → 0:13 |
| **Rareté honnête** | 10 paires, stock réel de la fiche | 0:20 → 0:23 |
| **Risque perçu réduit** | Paiement mobile money validé sur téléphone, suivi QR, WhatsApp | 0:16 → 0:18 et 0:23 |
| **Friction supprimée** | QR = fiche ouverte, zéro recherche | 0:23 → 0:26 |

Pas de faux « plus que 2 en stock », pas de faux prix barré : la crédibilité fait
la conversion sur un produit à 30 000 F.

---

## 4. Légendes prêtes à publier

### Facebook (vidéo 9:16 en natif)

> La Nike Air Max 95 est arrivée à Daloa. 👟
>
> Neuve, dans son carton d'origine, pointures 40 à 45 — 30 000 F.
> Livraison Daloa 1 000 F, paiement Wave / Orange Money / MTN / Moov / Djamo,
> suivi de commande par QR code.
>
> Il y en a 10. Précisez votre pointure en note, on s'occupe du reste.
> 👉 perokado.com (rayon Mode) · 📱 WhatsApp +225 05 01 30 33 43


### Facebook — vidéo 30 s (version courte, prête à coller)

> 👟 **Elle est là.**
>
> La Nike Air Max 95, neuve, dans son carton d'origine.
> Pointures 40 à 45 — **30 000 F**.
>
> ✅ Bulles d'air visibles, daim et mesh
> ✅ 10 paires seulement, précisez votre pointure en note
> 🚚 Livré à Daloa 1 000 F (périphérie 1 500 F)
> 💳 Wave · Orange Money · MTN · Moov · Djamo
>
> 👉 perokado.com — rayon Mode
> 📱 WhatsApp +225 05 01 30 33 43
>
> #Daloa #CotedIvoire #NikeAirMax95 #SneakersAbidjan #Perokado

Premier commentaire à épingler :

> Pointures disponibles : 40 · 41 · 42 · 43 · 44 · 45. Mettez votre pointure en
> note à la commande, on prépare le colis le jour même. Pour aller plus vite :
> https://wa.me/2250501303343

Version « une ligne » pour la story / le partage :

> Nike Air Max 95 neuve, carton d'origine, 40 → 45 : 30 000 F, livrée à Daloa
> pour 1 000 F. perokado.com 👟

### Instagram / TikTok (Reels)

> Air Max 95 · 30 000 F · carton inclus 📦
> 6 pointures, 10 paires, livraison Daloa 1 000 F.
> Lien en bio → perokado.com 👟
> #Daloa #CotedIvoire #AirMax95 #SneakersAbidjan #Perokado

### Statut WhatsApp (30 s, sans son)

> 👟 NIKE AIR MAX 95 — 30 000 F
> Neuve, carton d'origine, 40 → 45
> Livraison Daloa 1 000 F
> perokado.com · 05 01 30 33 43

### Message aux clients qui demandent « c'est combien ? »

> La Air Max 95 est à 30 000 F, carton d'origine, pointures 40 à 45.
> Livraison Daloa 1 000 F (périphérie 1 500 F). Vous pouvez payer par Wave,
> Orange Money, MTN, Moov ou Djamo. Dites-moi votre pointure, je vous prépare la
> commande : perokado.com/produit/nike-air-max-95-neuve-avec-carton-pointures-40-a-45

---

## 5. Régénérer ou modifier

```bash
# 1) musique + sound design seuls (lit)  -> video-assets/build/promo_airmax.wav
python3 video-assets/motion/promo_audio.py

# 2) voix off + sous-titres (relit le lit, écrit cues.json) -> même .wav
python3 video-assets/motion/promo_voice.py

# 3) aperçus PNG pour vérifier des instants
python3 video-assets/motion/promo_airmax.py preview 2 8 12 19 25 29

# 4) rendu complet (≈30 s de calcul, 900 images)
python3 video-assets/motion/promo_airmax.py
```

- **Textes / Prix** : dans `p01()` … `p09()` de `video-assets/motion/promo_airmax.py`.
- **Photo produit** : remplacer `video-assets/motion/assets/airmax-95.jpg`
  (format portrait, 960 × 1280 conseillé) et ajuster les zones `Z_SHOES`,
  `Z_AIR`, `Z_MESH`, `Z_SOLE`, `BOX_CARTON` en haut du fichier.
- **QR** : régénéré avec l'URL de la fiche (`qrcode`) dans
  `video-assets/motion/assets/qr-airmax.png` — à refaire si le slug change.
- **Voix** : `video-assets/motion/assets/vo/*.mp3` + `promo_voice.py`
  (ancres de placement et textes des sous-titres en haut du fichier).
- **Version 16:9** : composition du master 9:16 sur fond flou (commande ffmpeg
  identique à celle de `VIDEO_3MIN_PEROKADO.md`, section 6).

---

## 6. Checklist avant publication

- [ ] La photo du spot correspond au coloris réellement vendu sur la fiche.
- [ ] Prix (30 000 F) et stock (10) à jour sur le site.
- [ ] Le QR ouvre bien la fiche (tester avec deux téléphones différents).
- [ ] Pointures annoncées disponibles (40 → 45).
- [ ] Livraison Daloa 1 000 F confirmée le jour de la publication.
- [ ] Numéro WhatsApp affiché : +225 05 01 30 33 43.
- [ ] Publier en 9:16 natif (pas de lien YouTube) — les sous-titres sont déjà dans l'image.
- [ ] Répondre aux commentaires dans l'heure (le spot est fait pour ça).

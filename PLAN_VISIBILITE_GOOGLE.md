# Pèrôkadô — Plan de visibilité sur Google

**Mis à jour le 13 décembre 2026** · branche `arena/ff626652-shopin30`

Objectif : que Pèrôkadô apparaisse quand quelqu'un tape sur Google
« perokado », « frigo Daloa », « groupe électrogène Daloa », « moto Apsonic prix »
ou « quincaillerie Daloa » — et que chaque article ait sa page, son prix et sa photo
dans les résultats.

---

## 1. Ce qui est déjà en place (vérifié dans le code)

| Élément | État |
|---|---|
| `robots.txt` autorisant tout sauf `/gestion`, `/admin`, `/vendeur`, `/api/admin` | ✅ |
| Sitemap statique (454 URL) + sitemaps dynamiques (`/api/sitemap.xml`, marketplace) | ✅ |
| Balises `<title>`, description, URL canonique, Open Graph par page | ✅ |
| Données structurées `OnlineStore` + `WebSite` (nom, adresse Daloa, horaires, villes desservies) | ✅ |
| Données structurées `Product` (prix, devise XOF, stock, état neuf, marque) | ✅ |
| Fil d'Ariane structuré (`BreadcrumbList`) | ✅ |
| Pages par rayon (`/rayon/mode`…) et par ville (`/ville/daloa`…) avec texte local | ✅ |
| Pages `/gestion`, `/admin`, `/vendeur` en `noindex` | ✅ |
| HTTPS, redirection `www`, site rapide, mobile-first | ✅ |
| Nom de domaine avec `www` cohérent dans les URL canoniques | ✅ |

## 2. Ce qui vient d'être ajouté (aujourd'hui)

1. **Vrai HTML pour les 454 pages** (`scripts/prerender.mjs`, lancé par `npm run build`).
   Avant, toutes les URL renvoyaient le même fichier : Google finissait par exécuter
   le JavaScript, mais **WhatsApp, Facebook et Bing ne le font pas** — une fiche
   partagée sur WhatsApp affichait le logo Pèrôkadô au lieu de la montre et de son prix.
   Désormais chaque page part avec son titre, sa description, son image et son prix.
2. **Aperçus de liens corrects** sur WhatsApp / Facebook / Telegram (Open Graph par
   article, par rayon, par ville).
3. **Contenu de repli `<noscript>`** : un robot qui n'exécute pas JavaScript lit
   quand même le nom, le prix et la disponibilité de l'article.
4. **Flux produits Google Merchant Center** : `https://www.perokado.com/api/feed.xml`
   (434 articles, prix, stock, marque, livraison) — c'est le ticket d'entrée des
   « fiches produits gratuites » dans la recherche Google.
5. **Vrais codes 404** sur les rayons et villes inconnus (fini les fausses pages
   indexées) et `noindex` sur la page de recherche.
6. **Recherche interne déclarée** à Google (`SearchAction` sur `/recherche?q=`).

---

## 3. Ce qu'il te reste à faire, pas à pas

> Les étapes 1 à 3 sont les seules qui dépendent de toi : elles se font avec tes
> comptes Google. Compte 1 h 30 en tout pour les trois premières.

### ÉTAPE 1 — Google Search Console (30 min) — **le plus urgent**

C'est l'outil qui dit à Google « voilà mon site, viens le lire ».

1. Va sur **search.google.com/search-console** avec le compte Google de Pèrôkadô
   (idéalement `perokado.com@gmail.com`).
2. Clique **Ajouter une propriété** → choisis **Préfixe d'URL** →
   tape `https://www.perokado.com/`.
3. Vérification : choisis **Balise HTML**.
   - Google te donne une ligne du type
     `<meta name="google-site-verification" content="XXXXXXXX" />`.
   - **Copie-la et envoie-la moi** : je l'insère dans `index.html` (1 ligne, 2 min)
     et tu n'as plus qu'à cliquer **Vérifier**. C'est la méthode la plus simple.
   - *(Alternative sans moi : vérification par **DNS** dans Vercel → Domains →
     perokado.com → DNS Records → ajouter l'enregistrement TXT fourni par Google.)*
4. Une fois vérifié : menu **Sitemaps** → ajoute ces trois adresses, une par une :
   - `sitemap.xml`
   - `api/sitemap.xml`
   - `api/sitemap-marketplace.xml`
5. Menu **Inspection de l'URL** : colle `https://www.perokado.com/`, clique
   **Demander une indexation**. Refais-le pour ces 10 pages (elles amènent le reste) :
   - `/`
   - `/rayon/quincaillerie-btp`
   - `/rayon/electromenager` (ou le rayon Frigos)
   - `/rayon/mode`
   - `/rayon/motos-tricycles`
   - `/ville/daloa`
   - 5 fiches produit qui se vendent (la Casio Edifice, un frigo, un WC, un groupe
     électrogène, la Air Max 95)
6. Reviens dans **Pages** au bout de 3–7 jours : tu verras « Indexée » ou
   « Explorée, non indexée » avec la raison. Envoie-moi la capture si quelque chose
   cloche.
7. Chaque semaine, regarde **Performances** : ce sont les mots sur lesquels Google
   te montre déjà. C'est la meilleure source d'idées d'articles (étape 6).

### ÉTAPE 2 — Fiche Google Business Profile (40 min) — **le plus rentable à Daloa**

90 % des recherches « quincaillerie Daloa » sont locales : sans fiche, tu n'existes
pas dans le « pack local » (les 3 adresses avec la carte).

1. Va sur **business.google.com** → **Ajouter votre établissement**.
2. Nom : **Pèrôkadô** (exactement, sans mots-clés ajoutés).
3. Catégorie principale : **Magasin de quincaillerie** (ou « Magasin d'électroménager »
   selon ce que tu vends le plus). Catégories secondaires : magasin de motos,
   magasin de téléphonie, magasin de chaussures.
4. **Adresse** : il me manque ton adresse exacte à Daloa (rue + point de repère :
   « en face de… », « à côté de… »). Donne-la moi, je l'ajoute aussi dans les données
   structurées du site pour que les deux soient identiques (c'est ce que Google
   recoupe). Si tu n'as pas de vitrine ouverte au public, choisis **Zone desservie**
   et indique Daloa, Issia, Vavoua, Zoukougbeu, Bouaflé, Sinfra, Gagnoa, Soubré.
5. Téléphone : **+225 05 01 30 33 43**. Site : `https://www.perokado.com`.
6. Horaires : ceux du site (lundi–samedi 08:00–19:30).
7. Vérification : Google envoie un code par **courrier postal** (2 à 3 semaines) ou
   propose une vérification **vidéo** — choisis la vidéo, c'est immédiat : tu filmes
   la façade, le local, ton téléphone qui affiche l'écran de vérification.
8. Une fois validée :
   - **Photos** : 10 minimum (façade, intérieur, rayons, équipe, produits phares).
     Les fiches avec photos reçoivent ~40 % de demandes d'itinéraire en plus.
   - **Produits** : ajoute les 20 meilleures ventes avec prix et photo (lien vers la fiche).
   - **Posts** : une publication par semaine (le spot Air Max, la Casio, une promo).
   - **Questions/réponses** : pose toi-même 5 questions et réponds (livraison, paiement,
     retrait, délais).
   - **Avis** : demande à chaque client livré de laisser un avis (voir étape 7).
9. Dans le site, je pourrai alors ajouter le lien de la fiche en `sameAs` — dis-moi
   quand elle est validée.

### ÉTAPE 3 — Google Merchant Center (20 min) — les fiches gratuites dans Google

C'est ce qui fait apparaître la photo, le prix et « En stock » directement dans les
résultats de recherche et dans l'onglet **Shopping**, sans publicité.

1. Va sur **merchants.google.com** → crée un compte au nom de Pèrôkadô.
2. **Informations sur l'entreprise** : nom, adresse (la même que la fiche Business),
   téléphone, site `https://www.perokado.com`.
3. **Vérifier et revendiquer le site** : Google propose soit un fichier HTML, soit une
   balise meta, soit un enregistrement DNS. Envoie-moi ce qu'il te donne, je l'ajoute
   (2 min).
4. **Produits → Flux → Ajouter un flux** :
   - Nom : `Catalogue Pèrôkadô`
   - Type : **Achat en ligne** (ou « Shopping en ligne »)
   - Méthode : **Récupération programmée (URL)**
   - URL : `https://www.perokado.com/api/feed.xml`
   - Fréquence : **quotidienne, 03:00**
   - Pays : Côte d'Ivoire · Langue : français · Devise : XOF
5. **Livraison** : déclare Daloa 1 000 F (commune), 1 500 F (périphérie),
   2 000 F (expédition), 2 500 F (objets lourds) — cohérent avec le site.
6. Lance la récupération, puis corrige les éventuels « articles non approuvés »
   (souvent : image trop petite ou description trop courte — je les corrige dans le code).
7. Dans Merchant Center, active **Fiches gratuites** (Croissance → Fiches gratuites).

### ÉTAPE 4 — Bing et les autres moteurs (10 min)

1. **bing.com/webmasters** → **Importer depuis Google Search Console** (un clic).
2. Vérifie que `sitemap.xml` est bien repris.
3. Bing alimente aussi **DuckDuckGo** et **ChatGPT/Copilot** : ce n'est pas du temps perdu.

### ÉTAPE 5 — Analytics et suivi (15 min)

1. Aujourd'hui le site n'a **aucun outil de mesure** : impossible de savoir combien de
   visiteurs viennent de Google.
2. Deux options :
   - **Vercel Analytics** (déjà ton hébergeur) : active-le dans le tableau de bord
     Vercel → onglet Analytics. Aucun cookie, aucun bandeau à changer. **Recommandé.**
   - **Google Analytics 4** : je dois alors modifier la politique de sécurité (CSP)
     du site pour autoriser `googletagmanager.com`, et mettre à jour la page
     « Confidentialité ». Dis-moi si tu le veux.
3. Objectif à 3 mois : 300 visites/mois venant de Google, dont la moitié sur des
   fiches produit.

### ÉTAPE 6 — Le contenu qui capte les recherches locales (1 article/semaine)

Google classe ce qui **répond à une question**. Un catalogue seul se classe mal ;
un catalogue + 10 guides se classe. Voici les 10 titres à écrire, dans l'ordre
(je peux les rédiger et les publier dans le site, dis-moi lesquels tu veux) :

1. « Combien coûte un groupe électrogène à Daloa en 2026 ? (prix, puissance, entretien) »
2. « Frigo ou congélateur : lequel choisir quand on a des coupures de courant à Daloa ? »
3. « Prix des motos Apsonic, Sania et Haojue en Côte d'Ivoire (125 cm³ et cargo) »
4. « Comment payer sur Pèrôkadô avec Wave, Orange Money, MTN, Moov ou Djamo »
5. « Construire à Daloa : la liste de quincaillerie complète (ciment, fer, WC, carrelage) »
6. « Livraison à Daloa : commune, périphérie, Issia, Vavoua — délais et tarifs »
7. « Vendre en ligne à Daloa : ouvrir sa boutique sur Pèrôkadô en 6 étapes »
8. « Groupe électrogène ou panneau solaire : que choisir pour une boutique ? »
9. « Les 10 outils INGCO qu'un maçon doit avoir sur un chantier »
10. « Pointures et entretien : nos conseils sneakers (Nike, New Balance, Timberland) »

Règles pour chaque article : 600–900 mots, une photo, un tableau de prix, un lien
vers 3 fiches produit et un appel à WhatsApp. Une page = une question.

### ÉTAPE 7 — Les avis clients (le levier n°1 de conversion)

1. Ajoute un **QR code** sur le reçu de livraison et sur le carton : il ouvre
   directement le formulaire d'avis Google de la fiche Business.
2. Envoie un message WhatsApp 24 h après la livraison : « Votre commande vous
   convient ? Un avis de 20 secondes nous aide énormément : [lien] ».
3. Réponds à **100 %** des avis, y compris les négatifs (réponse factuelle, sans
   polémique) — Google regarde la réactivité.
4. Objectif : 20 avis la première année, note ≥ 4,5.

> Une fois les avis réels collectés, je pourrai les afficher sur le site avec le
> balisage `AggregateRating` (étoiles dans Google). **Je ne le ferai pas avant
> d'avoir de vrais avis** : des notes inventées font blacklister le site.

### ÉTAPE 8 — Notoriété et liens (1 h, puis 15 min/mois)

1. **Page Facebook** : mets le lien du site dans « À propos », et le lien Facebook
   dans le pied de page du site (je l'ajoute dès que tu me donnes l'URL).
2. **WhatsApp Business** : renseigne l'adresse du site dans le profil, active le
   catalogue avec 10 articles qui renvoient vers `perokado.com`.
3. **Annuaires ivoiriens** : crée la fiche Pèrôkadô sur les annuaires d'entreprises
   locaux (mêmes nom, adresse, téléphone — c'est la répétition qui rassure Google).
4. **Partenaires** : demande aux commerçants de la Marketplace de mettre un lien vers
   leur boutique Pèrôkadô sur leur page Facebook.
5. **Presse locale / pages Facebook d'annonces Daloa** : un article ou un post repris
   par un média local vaut plus que 50 annuaires.

---

## 4. Ce que je peux faire ensuite, côté technique

Par ordre d'impact :

| Action | Impact | Effort |
|---|---|---|
| Réduire le poids du catalogue au premier chargement (411 kB de JS) | Vitesse / mobile = classement | moyen |
| Pages « marque » (`/marque/ingco`, `/marque/nike`…) | Capte « INGCO Daloa » | faible |
| Guides SEO ci-dessus (10 articles) | Le plus gros levier | moyen |
| Convertir toutes les photos en WebP + `srcset` partout | Vitesse | faible |
| Avis clients réels + balisage `Review` | Étoiles dans Google | après étape 7 |
| Ajouter l'adresse exacte + `sameAs` Facebook dans le schéma | Cohérence locale | faible |
| Fil d'Ariane visible sur les fiches (pas seulement dans le code) | Expérience + SEO | faible |

## 5. Calendrier réaliste

| Quand | Quoi |
|---|---|
| **Aujourd'hui** | Search Console vérifiée + sitemaps envoyés + 10 pages en indexation |
| **Semaine 1** | Fiche Business Profile créée et vérifiée, 10 photos, 20 produits |
| **Semaine 1–2** | Merchant Center + flux `feed.xml` approuvé |
| **Mois 1** | 4 guides publiés, QR avis en place, 5 premiers avis |
| **Mois 2** | 4 guides de plus, pages marque, Bing, Analytics activé |
| **Mois 3** | 300 visites/mois depuis Google, 30 fiches indexées, premières ventes attribuées |

> **À savoir** : un site neuf met **3 à 8 semaines** à apparaître sur son propre nom
> et **2 à 4 mois** sur des requêtes comme « frigo Daloa ». Ce n'est pas un problème
> technique, c'est le temps que Google donne à un site pour prouver sa fiabilité.
> Les étapes 1 et 2 sont donc à faire **aujourd'hui**, même si les résultats
> n'arrivent pas tout de suite.

---

## 6. Jèko (paiement) — points à vérifier de ton côté

Le problème n'est pas résolu ; voici ce qu'il faut confirmer avec Jèko avant que je
puisse débloquer quoi que ce soit côté code :

1. **Compte marchand validé** (KYC : registre de commerce, pièce d'identité, compte
   de règlement) — sans validation, les paiements sont refusés en production.
2. **Clés de production** : `JEKO_API_KEY`, `JEKO_API_KEY_ID`, `JEKO_STORE_ID`
   renseignées dans Vercel (environnement **Production**, pas seulement Preview).
3. **URL de webhook** déclarée chez Jèko : `https://www.perokado.com/api/payments/jeko/webhook`
   avec le secret `JEKO_WEBHOOK_SECRET` identique des deux côtés.
4. **Test de bout en bout** : une commande à 100 F, un paiement Wave, et vérification
   que le statut passe bien à « payée » sans intervention manuelle.
5. **Le message d'erreur exact** que Jèko renvoie (code HTTP + texte) : envoie-le moi,
   je le traduis en correction de code.

Dis-moi lequel de ces cinq points bloque et je reprends le sujet à ce niveau.

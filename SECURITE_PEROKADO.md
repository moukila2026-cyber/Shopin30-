# PÈRÔKADÔ — Dossier de sécurité et procédure anti-intrusion

> Version du 12 décembre 2026 · branche `arena/ff626652-shopin30`
> Ce document décrit **ce qui protège Pèrôkadô**, **ce qu'il vous reste à faire
> dans vos comptes** et **comment réagir en cas d'attaque**. Il ne promet pas
> l'invulnérabilité (elle n'existe pas) : il rend l'intrusion coûteuse,
> détectable et réparable.

---

## 0. En une page

| Question | Réponse courte |
|---|---|
| Le site peut-il être « piraté » par une faille applicative courante ? | Les familles connues sont fermées et **testées automatiquement** : injection SQL, XSS, CSRF, force brute, contournement de rôle, upload malveillant, redirection ouverte, fuite de secret. |
| Qu'est-ce qui reste le point faible n°1 ? | **Vos comptes** : boîte e-mail, GitHub, Vercel, Neon, registrar du domaine, Jèko. Un mot de passe réutilisé ou sans double authentification ouvre plus de portes que n'importe quel bug. |
| Que dois-je faire aujourd'hui ? | Section 5 : checklist de 20 minutes (double authentification, rotation des secrets, sauvegarde, surveillance). |
| Comment savoir si quelqu'un essaie d'entrer ? | Console `/gestion` → onglet **Statistiques & Journal** → bloc **Sécurité** (détail) et `GET /api/health` (public : `security.ok`). |
| Que faire en cas d'incident ? | Section 8 : procédure minutée (30 min / 2 h / 24 h / 72 h). |

---

## 1. Modèle de menaces (ce contre quoi on se protège réellement)

| # | Menace | Exemple concret à Daloa | Statut |
|---|---|---|---|
| 1 | **Vol de compte administrateur** | Mot de passe deviné, réutilisé, ou lu dans un message WhatsApp | Mot de passe fort exigé en production + limitation à 10 essais/15 min/IP + délai constant + journalisation |
| 2 | **CSRF** | Une page piégée fait agir le navigateur d'un agent connecté | `SameSite=Lax` + contrôle `Origin` + refus `Sec-Fetch-Site: cross-site` |
| 3 | **Injection SQL** | Champ de recherche ou code promo piégé | 100 % de requêtes paramétrées (`$1`, `$2`…), aucun SQL construit par concaténation |
| 4 | **XSS / vol de session** | Avis client ou description d'article contenant du script | React échappe tout + CSP `script-src 'self'` + cookie `HttpOnly` (illisible en JavaScript) |
| 5 | **Contournement de rôle (IDOR / élévation)** | Un livreur tente d'ouvrir les paiements, un vendeur tente la console | Contrôle serveur à chaque requête, re-vérification en base du statut agent/vendeur, cloisonnement testé |
| 6 | **Upload malveillant** | Faux `.jpg` contenant du HTML/SVG ou un exécutable | Vérification des *magic bytes* JPG/PNG/WebP + 4 Mo max + `Content-Type` forcé + `nosniff` |
| 7 | **Force brute / bourrage d'identifiants** | 10 000 essais automatisés sur `/api/admin/login` | Limiteurs dédiés par route, blocage temporaire, politique de mot de passe, codes agents révocables |
| 8 | **Fuite de données personnelles** | Numéros de clients exposés publiquement | Champs sensibles retirés des réponses publiques, routes financières réservées à l'administrateur |
| 9 | **Redirection de paiement / phishing** | Lien de retour Jèko détourné vers un faux site | Origine canonique (`PUBLIC_ORIGIN`), hôte vérifié, domaine Jèko validé côté serveur **et** côté navigateur |
| 10 | **Déni de service simple** | Rafale de commandes ou de recherches de suivi | Limiteurs par route + corps JSON borné (256 Ko) + photos exclues du quota (réseaux mobiles partagés) |
| 11 | **Fuite de secret dans les logs / réponses** | Clé API affichée dans une erreur | Erreurs génériques côté client, diagnostic de sécurité sans valeur de secret, `.env` ignoré par Git |
| 12 | **Usurpation par en-tête `Host`** | Lien de retour de paiement pointant vers `pirate.com` | `PUBLIC_ORIGIN` prioritaire + liste d'hôtes de confiance, jamais l'en-tête brut |
| 13 | **Compromission de la chaîne de dépendances** | Paquet npm piégé | `npm ci` (versions verrouillées), `npm audit` à 0 vulnérabilité connue, aucune dépendance exotique |
| 14 | **Accès direct à la base de données** | Mot de passe Neon dans un dépôt ou un écran partagé | Secrets en variables d'environnement Vercel (type *sensitive*), jamais dans le code ni dans Git |

---

## 2. Mesures appliquées dans le code (cette livraison)

Toutes les mesures ci-dessous sont couvertes par des tests automatisés
(`npm test` → **77 tests**, dont 16 dédiés à la sécurité).

### 2.1 Authentification et sessions

- Sessions signées **HMAC-SHA256**, durée de vie 12 h, jeton aléatoire `jti`.
- Mot de passe administrateur comparé en **temps constant** (`timingSafeEqual`).
- Cookies `HttpOnly` + `SameSite=Lax` + `Secure` en HTTPS : ni JavaScript ni un
  site tiers ne peuvent les lire.
- **Codes agents** stockés **hachés** en base, révocables instantanément ; le
  statut est revérifié à **chaque** requête (une révocation coupe l'accès dans la
  seconde).
- Comptes vendeurs : mot de passe **scrypt** (sel aléatoire, coût 16 384),
  jamais renvoyé ni journalisé.
- Nouvelle **politique de mot de passe** pour les vendeurs : 10 caractères
  minimum, refus des mots de passe courants (`123456`, `motdepasse`, `azerty`,
  `perokado`, `daloa`…), refus des suites d'un seul caractère ou de chiffres
  seuls. Les anciens comptes restent connectables ; le changement de mot de passe
  impose la nouvelle règle.
- Échec de connexion : réponse **générique** (aucune indication sur l'existence
  du compte), délai constant de 350 ms en production, **journalisation** avec IP.

### 2.2 Autorisations (principe du moindre privilège)

- `admin` ≠ `agent` ≠ `vendeur` : trois espaces, trois jeux de routes.
- Un jeton vendeur valide reçoit **403** sur la console d'administration (testé).
- Les routes **financières et partenaires** (`/api/admin/payouts`,
  `/api/admin/marketplace`, `/api/admin/security`) sont désormais réservées à
  l'**administrateur principal** ; l'onglet Marketplace est masqué pour les
  agents.
- Les photos et articles d'un vendeur ne sont modifiables que par **son**
  propriétaire (vérification en base, pas dans le jeton).
- Aucune donnée sensible (téléphone, e-mail, numéro Wave de reversement) n'est
  exposée sur la vitrine publique.

### 2.3 Anti-CSRF renforcé

Trois barrières sur toute requête qui modifie quelque chose :

1. `Sec-Fetch-Site: cross-site` → **403** immédiat (en-tête posé par le
   navigateur, non falsifiable par une page web) ;
2. `Origin` doit correspondre à l'hôte servi ou à une origine explicitement
   autorisée (`PUBLIC_ORIGIN`, `ADMIN_ORIGIN`, `ALLOWED_ORIGINS`) ;
3. le cookie de session est `SameSite=Lax` (deuxième verrou indépendant).

Le webhook Jèko reste hors de ce filtre (il vient de Jèko, pas d'un navigateur)
et conserve sa **signature HMAC** comparée en temps constant.

### 2.4 En-têtes HTTP et navigateur

- **CSP** stricte en production : `default-src 'self'`, `script-src 'self'`,
  `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
  `frame-ancestors 'self'` → **plus aucun site externe ne peut encadrer le site
  ou la console** (anti-clickjacking).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `X-Permitted-Cross-Domain-Policies: none`, `Permissions-Policy` minimal
  (caméra/micro coupés), HSTS 2 ans + preload.
- `X-Powered-By` supprimé : la pile serveur n'est plus annoncée.

### 2.5 Anti-abus et disponibilité

- Limiteurs dédiés : connexion admin (10/15 min), connexion vendeur, inscription,
  commande, avis, suivi de colis, changement de mot de passe vendeur.
- **Photos produits exclues** du quota général : sur un réseau mobile partagé
  (NAT opérateur), une page de 24 articles ne doit pas bloquer plusieurs clients.
- Corps JSON borné à **256 Ko**, photos à **4 Mo**.
- **`trust proxy` sécurisé** : en accès direct à l'application, `X-Forwarded-For`
  n'est plus cru — impossible de contourner les limiteurs en changeant d'IP à
  chaque requête. Sur Vercel, un seul saut est déclaré automatiquement.
- L'authentification est vérifiée **avant** de lire un corps binaire de 4 Mo.

### 2.6 Chaîne de paiement et redirections

- Montants **recalculés côté serveur** : un prix envoyé par le navigateur est
  ignoré.
- Retour Jèko construit à partir de `PUBLIC_ORIGIN` (ou d'un hôte de confiance),
  **jamais** d'un en-tête `Host` arbitraire.
- Réponse Jèko validée : domaine `pay.jeko.africa`, HTTPS, montant, devise,
  boutique, référence.
- Côté navigateur, une **seconde vérification** empêche toute redirection hors de
  `pay.jeko.africa` même si une donnée était altérée en base.
- Webhook : signature HMAC-SHA256 obligatoire, événement et montant revérifiés,
  confirmation **idempotente** (un rejeu ne double pas le paiement).

### 2.7 Données et confidentialité

- Un `requestId` de commande (idempotence) ne révèle la commande **qu'au même
  numéro de téléphone normalisé** : impossible de lire la commande d'autrui avec
  une référence devinée.
- Le suivi de colis exige le **jeton QR secret** (32 caractères aléatoires,
  comparaison en temps constant) ou le **numéro du client**.
- Les réponses publiques sont filtrées (`vendorBasePrice`, commissions,
  `wavePhone`, numéros de reversement supprimés).
- Les photos uploadées sont servies avec le type MIME réel détecté et `nosniff` :
  un fichier piégé ne peut pas s'exécuter dans le navigateur.

### 2.8 Journalisation et détection

- Table `audit_logs` : connexions réussies, **échecs de connexion** (avec IP et
  type de justificatif), inscriptions vendeurs, changements de mot de passe,
  révocations, paiements confirmés, modifications de catalogue.
- Nouvel endpoint **`GET /api/admin/security`** (administrateur uniquement) :
  posture de configuration + 200 derniers évènements.
- Nouveau bloc **« Sécurité & configuration »** dans `/gestion` → onglet
  *Statistiques & Journal* : avertit si la clé de session est dérivée du mot de
  passe, si `ADMIN_PASSWORD` est trop court, etc.
- `GET /api/health` public expose un diagnostic **minimal et sans secret** :
  `security.ok` (configuration saine ou non) et `security.production`. Le détail
  (clé dérivée, mot de passe court) est réservé à l'administrateur connecté :
  l'afficher publiquement indiquerait à un attaquant quelle faiblesse viser.
- Fichier **`/.well-known/security.txt`** : canal de signalement de vulnérabilité.

### 2.9 Robustesse des entrées

- Toutes les entrées validées par **Zod v4** (types, bornes, énumérations,
  longueurs), corps inconnus ignorés.
- URL de visuel limitée à `/images/…` ou `https://…` : plus de
  `javascript:`/`data:` stocké.
- Numéro WhatsApp validé (8 à 15 chiffres, indicatif accepté).
- Identifiants produits limités à `[a-z0-9-]`.
- Erreurs : message métier en français, **jamais** de trace technique, de requête
  SQL ou de chaîne de connexion renvoyée au client.

---

## 3. Ce qui a été vérifié automatiquement

`tests/securite.test.js` (16 tests) + les 61 tests fonctionnels existants.

| Test | Ce qu'il prouve |
|---|---|
| S1 | CSP sans cadre externe, `nosniff`, pas de `X-Powered-By`, politique de référent |
| S2 | Refus d'un appel inter-sites **même sans cookie** (`Sec-Fetch-Site`) |
| S3 | Une origine légitime n'est pas bloquée (pas de faux positif) |
| S4 | Cookie `HttpOnly` + `SameSite=Lax` + `Secure` en production |
| S5 | Jeton falsifié ou absent → 401 |
| S6 | Agent interdit sur paiements/marketplace/sécurité ; vendeur interdit sur l'admin |
| S7 | Mots de passe faibles refusés à l'inscription |
| S8 | Aucun mot de passe en clair en base ni dans les réponses (`scrypt$…` uniquement) |
| S9 | `javascript:` dans une URL de visuel et faux numéro WhatsApp rejetés |
| S10 | Webhook Jèko sans signature valide → 401 |
| S11 | 404 JSON sans trace technique |
| S12 | `/api/health` et `/api/admin/security` ne contiennent **aucun** secret (le diagnostic public ne révèle pas la faiblesse exacte) |
| S13 | Les échecs de connexion sont bien journalisés |
| S14 | 11ᵉ tentative de connexion → **429** (blocage) |
| S15 | Un `requestId` connu ne donne pas accès à la commande d'un autre client |
| S16 | Un numéro partageant les 8 derniers chiffres ne permet pas de suivre le colis d'autrui |

Lancer la vérification complète :

```bash
npm ci          # installe exactement les versions verrouillées
npm test        # 77 tests
npm run build   # build de production
npm audit       # 0 vulnérabilité connue au 12/12/2026
```

---

## 4. État observé de la production (Vercel)

Vérifié via le connecteur Vercel le 12/12/2026, **sans lire aucune valeur
secrète** :

| Élément | Constat | Action |
|---|---|---|
| Projet `perokado` (Vite) | Déploiements `READY` | — |
| `SESSION_SECRET` | **présent**, type *sensitive* | ✅ clé dédiée (pas de dérivation du mot de passe) |
| `DATABASE_URL` (Neon) | présent, type *sensitive* | ⚠️ vérifier `sslmode=verify-full` (voir §5.3) |
| `WHATSAPP_NUMBER` | `2250501303343` | conforme |
| `ADMIN_PASSWORD` | à confirmer dans **Settings → Environment Variables** | ⚠️ 16 caractères minimum recommandés, jamais réutilisé ailleurs |
| `JEKO_*` | à confirmer | tant que Jèko n'est pas activé, **aucune commande n'est encaissée** (503 volontaire) |
| Supabase | projet `hope-services-db` **inactif**, sans lien avec Pèrôkadô | Pèrôkadô utilise **Neon** ; ne pas brancher Supabase en accès public |

> Rappel : les variables de type *sensitive* ne sont **plus relisibles** après
> création. Si vous avez un doute sur `ADMIN_PASSWORD`, **faites-le tourner**
> (§5.2) plutôt que d'essayer de le retrouver.

---

## 5. Procédure à exécuter de votre côté (le plus important)

### 5.1 Les 20 minutes qui comptent le plus

1. **Double authentification (2FA)** sur :
   - la boîte e-mail qui administre le domaine et Vercel (c'est la clé de tout) ;
   - GitHub (`Settings → Password and authentication → TOTP`) ;
   - Vercel (`Account Settings → Security → Two-Factor Authentication`) ;
   - Neon, Jèko, et le registrar du domaine `perokado.com`.
2. **Gestionnaire de mots de passe** (Bitwarden gratuit) : un mot de passe unique
   par service, 20 caractères.
3. **Retirer les accès inutiles** : Vercel → Team → Members ; GitHub → Settings →
   Collaborators. Chaque personne qui a accès au dépôt peut déployer du code.
4. **Vérifier `ADMIN_PASSWORD`** dans Vercel : 16+ caractères, unique, jamais
   envoyé par WhatsApp ni noté dans un cahier. Il n'est **pas** le même que le mot
   de passe de votre e-mail.
5. Activer les **notifications de connexion** Vercel et GitHub par e-mail.

### 5.2 Rotation des secrets (à faire si doute, ou tous les 6 mois)

```bash
# 1. Générer une nouvelle clé de session (64 caractères hexadécimaux)
npm run secret:generate

# 2. Vercel → projet perokado → Settings → Environment Variables
#    SESSION_SECRET = <nouvelle valeur>  (Production + Preview)
#    ADMIN_PASSWORD = <nouveau mot de passe 16+ caractères>
#    Puis Deployments → Redeploy (sans cache)

# 3. Conséquences normales : toutes les sessions ouvertes sont déconnectées.
# 4. Révoquer les codes agents devenus inutiles : /gestion → Équipe & Codes.
# 5. Vérifier : /api/health doit afficher "security":{"ok":true,...}
#    et /gestion → Statistiques & Journal doit afficher « Dédiée ✓ » et
#    « Robuste ✓ » sans aucun avertissement.
```

Si vous changez le mot de passe **Neon**, faites-le dans Neon **puis** dans
`DATABASE_URL` sur Vercel, puis redéployez. Un décalage de quelques minutes rend
le site indisponible (503) : faites-le en heure creuse.

### 5.3 Base de données (Neon)

1. Dans Neon, créer un rôle dédié à l'application (pas le rôle owner).
2. `DATABASE_URL` doit contenir **`sslmode=verify-full`** :
   `postgresql://user:motdepasse@ep-xxxx-pooler.eu-west-3.aws.neon.tech/neondb?sslmode=verify-full`
   (`require` chiffre mais **ne vérifie pas** l'identité du serveur).
3. Activer la **restauration dans le temps** (PITR) si votre offre le permet, et
   programmer un export hebdomadaire (§6).
4. Ne jamais coller `DATABASE_URL` dans un ticket, un message ou une capture
   d'écran.

### 5.4 Vercel

1. `Settings → Deployment Protection` : protéger les **Preview** par mot de passe
   (les branches de travail ne doivent pas être publiques).
2. `Settings → Git` : vérifier que seul le dépôt officiel peut déployer la
   production.
3. `Settings → Domains` : HTTPS actif sur `perokado.com` et `www`.
4. Variables d'environnement : type **Sensitive** pour tous les secrets.
5. Ne jamais mettre de secret dans une variable préfixée `VITE_` : tout ce qui
   commence par `VITE_` est **public** dans le JavaScript du navigateur.

### 5.5 Jèko (paiement)

1. Clés API et secret de webhook **uniquement** dans Vercel (jamais dans le code).
2. URL de webhook à déclarer : `https://www.perokado.com/api/webhooks/jeko`.
3. Garder `JEKO_ENABLED=false` tant que le compte marchand n'est pas validé :
   c'est ce qui empêche aujourd'hui toute commande non encaissable.
4. En cas de fuite suspectée : régénérer le secret de webhook chez Jèko, puis le
   mettre à jour dans Vercel et redéployer.

---

## 6. Sauvegardes et restauration (obligatoire)

Sans sauvegarde testée, une intrusion devient une perte définitive.

| Donnée | Où | Fréquence | Conservation |
|---|---|---|---|
| Base complète (produits, commandes, vendeurs, avis) | `pg_dump` chiffré, stockage séparé (Google Drive privé / disque chiffré) | 1×/semaine | 8 semaines |
| Photos produits | export du dossier + base (les photos sont en base) | 1×/mois | 6 mois |
| Code | GitHub (dépôt officiel) | à chaque commit | illimité |
| Configuration | liste des **noms** de variables (jamais les valeurs) | à chaque changement | — |
| Clés/secrets | gestionnaire de mots de passe | à chaque rotation | — |

Exemple d'export (ordinateur de confiance, jamais dans le dépôt) :

```bash
# Remplacez la chaîne par celle de Neon, puis chiffrez immédiatement le fichier.
pg_dump "$DATABASE_URL" --no-owner --format=custom -f perokado-$(date +%F).dump
gpg --symmetric --cipher-algo AES256 perokado-$(date +%F).dump
```

**Test de restauration** : une fois par trimestre, restaurez sur une base Neon de
test et vérifiez que le catalogue et les dernières commandes sont présents. Une
sauvegarde jamais restaurée n'est pas une sauvegarde.

---

## 7. Surveillance : comment voir une attaque arriver

### Quotidien (2 minutes)

- `/gestion` → **Statistiques & Journal** : cherchez `auth.login_failed`,
  `vendor.login_failed`, `security` dans les dernières lignes.
- WhatsApp : aucune demande d'« urgence » ne doit vous pousser à communiquer un
  mot de passe. Pèrôkadô **ne demande jamais** votre mot de passe.

### Hebdomadaire (10 minutes)

- `https://www.perokado.com/api/health` : `storage.durable = true`,
  `security.ok = true`.
- Vercel → **Logs** : erreurs 5xx anormales, pics de 429.
- Vercel → **Deployments** : aucun déploiement que vous n'avez pas déclenché.
- Neon → métriques : pics de connexions ou de lectures inhabituels.
- Google Search Console : alertes de sécurité / pages suspectes.

### Alertes automatiques (30 minutes à installer une fois)

1. **UptimeRobot** (gratuit) : surveillance de `https://www.perokado.com/api/health`
   toutes les 5 minutes, alerte e-mail + SMS en cas d'échec.
2. **Telegram** : le bot configuré (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`)
   reçoit déjà chaque commande ; gardez-le dans un groupe privé.
3. Vercel → **Notifications** : activer les alertes de déploiement en échec.
4. GitHub → **Watch → Custom → Security alerts** sur le dépôt.

### Signaux d'alerte à ne jamais ignorer

- plusieurs `auth.login_failed` depuis une IP inconnue en quelques minutes ;
- un nouvel agent ou un nouveau vendeur que vous n'avez pas créé ;
- un prix, un stock ou un numéro Wave modifié sans votre action ;
- un déploiement Vercel que vous n'avez pas lancé ;
- un e-mail « Vercel/GitHub » demandant de « confirmer vos identifiants » (phishing).

---

## 8. Procédure d'incident (à imprimer)

> Objectif : **contenir**, **constater**, **corriger**, **prévenir**.

### Dans les 30 premières minutes — contenir

1. **Ne supprimez rien** (les journaux sont la preuve).
2. Sur Vercel : `Settings → Environment Variables` →
   - changer `ADMIN_PASSWORD` (16+ caractères) ;
   - changer `SESSION_SECRET` (`npm run secret:generate`) ;
   - **Redeploy**.
   Toutes les sessions sont invalidées, y compris celle de l'attaquant.
3. WhatsApp : prévenir l'équipe que la console est en maintenance ; personne ne
   partage d'identifiant.
4. Si un code agent est suspect : `/gestion` → **Équipe & Codes** → révoquer.
5. Si un vendeur est suspect : `/gestion` → **Marketplace** → suspendre la
   boutique (ses articles disparaissent immédiatement du site).
6. Si Jèko est concerné : désactiver `JEKO_ENABLED` sur Vercel (le checkout
   s'arrête proprement, aucune commande n'est perdue) et contacter Jèko.

### Dans les 2 heures — constater

1. Copier (sans les modifier) : les logs Vercel de la période, `/api/admin/security`
   (200 derniers évènements), les lignes `audit_logs` suspectes.
2. Lister ce qui a été touché : commandes, prix, stocks, comptes, reversements.
3. Vérifier les e-mails de connexion Vercel / GitHub / Neon (IP, pays, heure).
4. Si la base est suspecte : faire une **copie** de la base avant toute
   correction (Neon → branche ou export).

### Dans les 24 heures — corriger

1. Corriger la cause (mot de passe faible, poste infecté, extension navigateur,
   accès partagé…). Un changement de mot de passe sans corriger la cause est
   inutile.
2. Faire tourner **tous** les secrets potentiellement exposés : Neon, Jèko,
   Telegram, e-mail.
3. Restaurer depuis une sauvegarde si des données ont été altérées ou effacées.
4. Révoquer les sessions GitHub/Vercel des appareils inconnus.

### Dans les 72 heures — informer et prévenir

1. Si des données personnelles de clients ont été exposées (nom, téléphone,
   adresse), informez-les **clairement** et signalez-le à l'**ARTCI** (autorité
   ivoirienne de protection des données) selon la loi n° 2013-450.
2. Rédiger un court retour d'expérience : cause, portée, correctifs, date.
3. Ajouter un test automatisé qui aurait détecté le problème.

### Numéros et contacts à garder hors ligne

- Hébergeur : Vercel (support + e-mail du compte).
- Base : Neon (support).
- Paiement : Jèko (support marchand).
- Domaine : registrar `perokado.com`.
- ARTCI : déclaration de violation de données.
- Police / gendarmerie : plainte en cas d'extorsion ou de chantage (conservez les
  messages, ne payez jamais).

---

## 9. Limites assumées (risques résiduels) et prochaines étapes

| Risque résiduel | Pourquoi | Recommandation |
|---|---|---|
| **Pas de 2FA sur la console admin** | Le mot de passe seul protège `/gestion` | Prochaine évolution : TOTP (Google Authenticator) pour l'administrateur. En attendant : mot de passe 20+ caractères dans un gestionnaire. |
| Limiteurs en mémoire | Sur Vercel, chaque instance a son compteur | Volume actuel très inférieur au seuil ; si le trafic explose, ajouter un limiteur distribué (Upstash Redis / Vercel Firewall). |
| Vérification TLS de la base | `pg` est configuré de façon permissive pour rester compatible | Utiliser `?sslmode=verify-full` dans `DATABASE_URL` (§5.3). |
| Sessions non révocables individuellement (admin) | Jeton signé sans état | La rotation de `SESSION_SECRET` invalide **toutes** les sessions (procédure §8). |
| Métadonnées EXIF des photos | Les images sont servies telles quelles | Supprimer les métadonnées avant envoi (outil `scripts/optimize-images.mjs` / galerie du téléphone). |
| Auto-validation des nouvelles boutiques | Réglage par défaut `marketplaceAutoApproveVendors` | Dans `/gestion → Zones & Paramètres`, désactiver l'auto-validation dès que la Marketplace décolle, et modérer chaque boutique. |
| Dépendance à Vercel/Neon/Jèko | Un incident fournisseur = site indisponible | Sauvegardes hors ligne (§6) + plan de communication client. |
| Ingénierie sociale | Un employé peut donner un code par téléphone | Règle interne : **aucun mot de passe ni code agent par message**. Les agents utilisent leurs propres codes, révocables. |

---

## 10. Conformité et bonnes pratiques (Côte d'Ivoire)

- **Loi n° 2013-450** relative à la protection des données à caractère personnel :
  finalité, proportionnalité, durée de conservation, information des personnes.
  Les données collectées ici (nom, téléphone, adresse, quartier) servent
  uniquement à livrer : ne les réutilisez pas pour du démarchage sans accord.
- **Consentement cookies** : la bannière existe ; n'ajoutez aucun traceur tiers
  tant qu'il n'est pas déclaré et accepté.
- **Droit d'accès et de suppression** : sur demande d'un client, supprimez ses
  données (commandes archivées, paniers abandonnés, avis) et confirmez par écrit.
- **Avis clients** : jamais d'avis inventés ni achetés — c'est une pratique
  trompeuse et un motif de sanction (et Google le détecte).
- **Prix et livraison** : affichage clair des frais, aucune « livraison gratuite »
  annoncée si elle est facturée.

---

## 11. Fichiers de référence

| Fichier | Rôle |
|---|---|
| `server/security.js` | Signature de session, scrypt, politique de mot de passe, posture de sécurité |
| `server/app.js` | En-têtes, anti-CSRF, limiteurs, rôles, origine canonique, webhooks |
| `server/validation.js` | Validation Zod de toutes les entrées |
| `server/store.js` | Requêtes paramétrées, transactions, journal d'audit |
| `server/automation.js` | Paiement Jèko, signature du webhook, alertes |
| `tests/securite.test.js` | 16 tests anti-intrusion |
| `vercel.json` | En-têtes HTTP de production |
| `public/.well-known/security.txt` | Canal de signalement |
| `.env.example` | Inventaire commenté des variables |

---

**Dernier mot.** La sécurité n'est pas un état, c'est une routine : 2FA partout,
mots de passe uniques, sauvegardes testées, journaux regardés, secrets tournés.
Le code de Pèrôkadô ferme les portes techniques ; les clés de ces portes sont
dans vos comptes. Gardez-les comme la caisse du magasin.

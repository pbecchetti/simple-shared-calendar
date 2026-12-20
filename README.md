# Simple Shared Calendar

Un calendrier partagé pour trouver les jours où tout le monde est disponible. Il convient à tout groupe qui se retrouve régulièrement : groupe de musique, troupe de théâtre, équipe de sport, association, amis… Chaque membre indique les jours où il est indisponible, et les admins du groupe ont une vue d'ensemble.

L'application est faite avec Angular et Firebase (authentification Google ou par lien envoyé par e-mail, et base de données Firestore).

---

## Sommaire

- [Rôles](#rôles)
- [Ce que chacun peut faire](#ce-que-chacun-peut-faire)
- [Règles de fonctionnement](#règles-de-fonctionnement)
- [Pages de l'application](#pages-de-lapplication)
- [Données et sécurité](#données-et-sécurité)
- [Limites connues et prochaines étapes](#limites-connues-et-prochaines-étapes)
- [Développement](#développement)

---

## Rôles

Les rôles sont définis **par groupe**. Une même personne peut être admin d'un groupe et simple membre d'un autre.

| Rôle       | Qui ?                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Membre** | Toute personne qui a créé un groupe ou l'a rejoint avec son code.                                                       |
| **Admin**  | Un membre qui gère le groupe, par exemple le manager, le coach ou le président de l'association. Il y en a au moins un. |

Un admin est toujours aussi membre du groupe. Sur la page d'accueil, un badge **Admin** apparaît sur les groupes que l'on gère.

---

## Ce que chacun peut faire

| Action                                                                  | Membre | Admin |
| ----------------------------------------------------------------------- | :----: | :---: |
| Se connecter avec Google ou un lien envoyé par e-mail                   |   ✅   |  ✅   |
| Modifier son nom affiché (Mon profil)                                   |   ✅   |  ✅   |
| Créer un nouveau groupe (on en devient admin)                           |   ✅   |  ✅   |
| Rejoindre un groupe avec un code d'invitation                           |   ✅   |  ✅   |
| Voir et copier le code ou le lien d'invitation de ses groupes           |   ✅   |  ✅   |
| Marquer ou démarquer ses jours d'indisponibilité                        |   ✅   |  ✅   |
| Quitter un groupe (sauf le dernier admin)                               |   ✅   |  ✅   |
| Supprimer son compte (Mon profil)                                       |   ✅   |  ✅   |
| Voir la vue groupe : indispos de chacun, jours bloqués, détail par jour |        |  ✅   |
| Renommer le groupe                                                      |        |  ✅   |
| Modifier le seuil d'indisponibilité                                     |        |  ✅   |
| Générer un nouveau code d'invitation                                    |        |  ✅   |
| Changer la bannière du groupe (10 au choix, ou sa propre image)         |        |  ✅   |
| Voir la liste des membres (nom et email)                                |        |  ✅   |
| Nommer un membre admin, ou lui retirer ce rôle                          |        |  ✅   |
| Retirer un membre du groupe                                             |        |  ✅   |
| Supprimer le groupe                                                     |        |  ✅   |

> Dans l'application, **seuls les admins voient les indisponibilités des autres**. Un membre simple ne voit et ne modifie que les siennes.
> Les règles Firestore autorisent quand même tous les membres à lire les indisponibilités du groupe : ce n'est pas une donnée jugée sensible. Pour réserver aussi cette lecture aux admins, il suffirait de modifier la règle `unavailabilities` dans `firestore.rules`.

---

## Règles de fonctionnement

### Groupes

- La personne qui crée un groupe en est le **premier membre et le premier admin**.
- Chaque groupe a un **code d'invitation** de 6 caractères, tiré au hasard. Toute personne connectée qui a ce code peut rejoindre le groupe. Sans le code actuel, impossible de rejoindre, même en connaissant l'adresse du groupe.
- On peut aussi partager un **lien d'invitation** (`/groups/join?code=ABC123`) : il ouvre « Rejoindre un groupe » avec le code déjà rempli. Les boutons **Lien** (accueil) et **Copier le lien** / **Partager…** (Gérer le groupe, Partager sur téléphone) le fournissent.
- Si la personne n'est pas connectée, elle passe par la page de connexion puis revient sur le lien, y compris avec la connexion par lien e-mail. Seules les adresses du site sont acceptées comme retour (pas de redirection vers un autre site).
- Seul un admin peut **supprimer** un groupe. Il doit taper le nom du groupe pour confirmer. Le groupe et toutes les indisponibilités de ses membres sont effacés définitivement.

### Admins

- Un groupe garde **toujours au moins un admin** : on ne peut ni retirer le rôle du dernier admin, ni le retirer du groupe.
- Un admin peut nommer d'autres admins, et retirer le rôle à un autre admin.
- Un admin peut se retirer lui-même ses droits s'il reste un autre admin. Il perd alors l'accès à la page de gestion.
- **Groupes créés avant l'arrivée des rôles** : ils n'ont pas d'admin enregistré. Leur **premier membre** est donc considéré comme admin. Il n'y a rien à corriger à la main.

### Code d'invitation

- Générer un nouveau code **désactive l'ancien** : il ne permet plus de rejoindre le groupe. Les membres déjà présents ne sont pas touchés.

### Retirer un membre

- Seul un admin peut retirer un membre, depuis **Gérer le groupe**. Il ne peut pas se retirer lui-même de cette façon : il doit **quitter** le groupe.
- Le membre retiré ne voit plus le groupe, et ses indisponibilités dans ce groupe sont effacées.

### Quitter un groupe

- Tout membre peut quitter un groupe : un membre simple avec le bouton **Quitter le groupe** du calendrier, un admin depuis la **Zone sensible** de Gérer le groupe.
- Ses indisponibilités dans ce groupe sont effacées, juste après son départ : si le départ échoue, rien n'est perdu.
- Quitter ou retirer un membre ne touche qu'à ce membre : quelqu'un qui a rejoint entre-temps reste dans le groupe.
- Le **dernier admin ne peut pas quitter** le groupe : il doit d'abord nommer un autre admin, ou supprimer le groupe.

### Indisponibilités

- Un clic sur un jour du calendrier le marque comme indisponible. Un second clic l'enlève.
- Chacun ne peut ajouter ou supprimer **que ses propres** indisponibilités.
- Le **seuil d'indisponibilité** est le nombre minimum de personnes indisponibles pour qu'un jour soit considéré comme **bloqué** pour le groupe.

### Vue groupe (admins)

- Sur le calendrier, un admin peut basculer entre **Mes indispos** (ses propres jours, qu'il modifie comme tout membre) et **Groupe**.
- En vue Groupe, chaque jour affiche le nombre de membres indisponibles (par exemple `2/5`) et prend une couleur :

  | Couleur | Statut              | Signification                              |
  | ------- | ------------------- | ------------------------------------------ |
  | Vert    | Tout le monde dispo | Personne n'est indisponible                |
  | Jaune   | Possible            | Des indisponibles, mais moins que le seuil |
  | Rouge   | Bloqué              | Le nombre d'indisponibles atteint le seuil |

- Un clic sur un jour affiche le détail : qui est indisponible et qui est disponible.
- En vue Groupe, un clic sur un jour ne modifie rien.
- Seuls les membres actuels sont comptés.

### Connexion

- On se connecte avec un compte **Google**, ou avec un **lien envoyé par e-mail** (sans mot de passe).
- Lien par e-mail : on saisit son adresse, on reçoit un lien de connexion, et on l'ouvre sur le même appareil. Si on l'ouvre sur un autre appareil, l'application redemande l'adresse pour confirmer. Un lien ne sert qu'une fois et expire au bout de quelques heures. La session reste ensuite ouverte sur l'appareil, comme avec Google.
- Une même adresse e-mail mène au même compte, qu'on se connecte avec Google ou avec un lien : mêmes groupes et mêmes indisponibilités.
- La connexion **Facebook** est codée mais masquée pour l'instant (Meta demande une vérification d'entreprise). Pour la réactiver : `FACEBOOK_ENABLED = true` dans [`src/app/signin/signin.ts`](src/app/signin/signin.ts).

### Bannière

- Chaque groupe a sa bannière, affichée en haut de son calendrier et de ses réglages, pour tous les membres. Les autres pages gardent la bannière par défaut (Mosaïque).
- Un admin la change dans **Gérer le groupe → Bannière** : 10 bannières au choix : 7 à thème (Sport, Musique, Théâtre, Entre amis, Anniversaire, Jeux, Vacances) et 3 neutres (Mosaïque, Montagnes, Nuit étoilée), ou une image envoyée depuis son appareil.
- Une image envoyée est recadrée au centre au format 1600 × 400 et compressée en JPEG dans le navigateur, puis enregistrée dans Firestore (pas besoin de Firebase Storage). Elle ne doit pas dépasser environ 500 Ko une fois compressée.
- Choisir une bannière de la liste supprime l'image envoyée.

### Profil

- À la première connexion, le nom affiché est celui du compte Google, ou le début de l'adresse e-mail (avant le @) pour une connexion par lien. Il peut être modifié dans **Mon profil**, et il n'est plus écrasé aux connexions suivantes.
- Ce nom est celui que voient les admins dans la liste des membres.
- La **photo** est celle du compte Google (pas de photo avec le lien par e-mail : les initiales s'affichent). Elle est mise à jour à chaque connexion. Dans **Mon profil**, on peut choisir d'afficher ses initiales à la place (« Utiliser mes initiales »), puis revenir à sa photo.
- Sans photo, ou si elle ne se charge pas, les initiales s'affichent dans un rond de couleur (toujours la même couleur pour un même nom).
- La photo apparaît dans le menu et dans la liste des membres des réglages du groupe.

### Suppression du compte

- Dans **Mon profil → Supprimer mon compte**, après avoir tapé « supprimer » pour confirmer.
- L'application quitte tous les groupes (les indisponibilités sont effacées), supprime les groupes dont on est le seul membre, efface la fiche `users/{id}`, puis supprime le compte de connexion Firebase. On arrive ensuite sur la page de connexion avec un message de confirmation.
- Si l'on est le **seul admin** d'un groupe qui a d'autres membres, le bouton est désactivé : il faut d'abord nommer un autre admin ou supprimer le groupe. Ces groupes sont listés avec un lien vers leurs réglages.
- Firebase n'accepte de supprimer un compte que si la dernière connexion date de moins de 5 minutes. Sinon, un compte Google confirme dans une fenêtre Google, et un compte à lien e-mail doit se reconnecter puis recommencer.
- Les règles Firestore n'ont pas changé : elles permettaient déjà de quitter un groupe, d'effacer ses indisponibilités et sa propre fiche.

### Appli installable

- Le site s'installe comme une appli (PWA) : icône sur l'écran d'accueil, ouverture sans barre d'adresse.
- **Android et ordinateur** (Chrome, Edge) : bouton **Installer l'appli** dans le menu et dans **Mon profil**, qui ouvre la fenêtre d'installation du navigateur.
- **iPhone** : Safari n'a pas de bouton d'installation ; **Mon profil** explique la marche à suivre (Partager → Sur l'écran d'accueil → Ajouter).
- Les fichiers de l'appli sont gardés en cache par un service worker : elle s'ouvre vite, même sans réseau (les données, elles, demandent une connexion).
- Quand une nouvelle version est en ligne, un bandeau « Une nouvelle version de l'appli est disponible » propose de **Recharger**.

---

## Pages de l'application

Le menu à gauche est présent sur toutes les pages, sauf la page de connexion. Changer de page ne recharge pas le navigateur.

Sur téléphone (écran de moins de 768 px), le menu est replié : le bouton ☰ en haut à gauche l'ouvre par-dessus la page. Il se referme en choisissant une page, en touchant à côté ou avec Échap. Le calendrier se resserre pour tenir sur 7 colonnes étroites.

| Adresse                    | Page                                               | Accès                                                                     |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------- |
| `/signin`                  | Connexion                                          | Tout le monde                                                             |
| `/confidentialite`         | Politique de confidentialité                       | Tout le monde, sans connexion (liens sur la connexion et dans Mon profil) |
| `/suppression-des-donnees` | Suppression des données                            | Tout le monde, sans connexion (liens sur la connexion et dans Mon profil) |
| `/groups`                  | Accueil : mes groupes                              | Connecté                                                                  |
| `/groups/new`              | Créer un groupe                                    | Connecté                                                                  |
| `/groups/join`             | Rejoindre un groupe (`?code=` pré-remplit le code) | Connecté                                                                  |
| `/group/:id`               | Calendrier du groupe                               | Membre du groupe (vue Groupe : admins)                                    |
| `/group/:id/settings`      | Gérer le groupe                                    | Admin du groupe (bouton sur le calendrier)                                |
| `/profile`                 | Mon profil                                         | Connecté (avatar ou lien dans le menu)                                    |

Une personne non connectée est redirigée vers `/signin`.

---

## Données et sécurité

### Modèle Firestore

```
users/{userId}
  name        nom affiché
  email       adresse e-mail du compte
  photoURL    photo du compte Google (null si masquée ou absente)
  photoHidden true si le membre préfère ses initiales
  groupIds    groupes rejoints

groups/{groupId}
  name                     nom du groupe
  joinCode                 code d'invitation
  unavailabilityThreshold  seuil d'indisponibilité
  memberIds                membres
  adminIds                 admins (absent sur les anciens groupes)
  banner                   bannière choisie (id de la liste, ou "custom" pour une image envoyée)

joinCodes/{code}
  groupId     groupe auquel mène ce code (permet de rejoindre sans pouvoir lister les groupes)

groups/{groupId}/joins/{userId}
  code        code tapé pour rejoindre, vérifié par les règles

groups/{groupId}/banner/image
  image       image envoyée, en JPEG (data URL)
  updatedAt   date d'envoi

groups/{groupId}/unavailabilities/{date_userId}
  userId      qui est indisponible
  dateStr     jour (AAAA-MM-JJ)
```

### Règles de sécurité

Les règles sont dans [`firestore.rules`](firestore.rules). L'application vérifie aussi ces droits à l'écran, mais **ce sont ces règles qui protègent réellement les données**.

| Donnée                          | Lecture                                                      | Écriture                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profil utilisateur              | Toute personne connectée, une fiche à la fois (pas de liste) | Uniquement soi-même                                                                                                                                                                                                                                                                                                                                                                |
| Groupe                          | Membres du groupe (pas de liste)                             | **Création** : on doit en être le seul membre et le seul admin.<br>**Modification** : un admin peut tout changer, s'il reste au moins un admin et que chaque admin est membre. Les autres peuvent seulement s'ajouter eux-mêmes aux membres (rejoindre, avec le code actuel du groupe), ou s'en retirer s'ils ne sont pas admin (quitter).<br>**Suppression** : admins uniquement. |
| Image de bannière               | Membres du groupe                                            | Admins uniquement : une image JPEG de 700 000 caractères maximum.                                                                                                                                                                                                                                                                                                                  |
| Code d'invitation (`joinCodes`) | Toute personne connectée qui connaît le code (pas de liste)  | Créé par un admin du groupe, uniquement pour le code actuel du groupe ; jamais modifié ; supprimé par un admin.                                                                                                                                                                                                                                                                    |
| Code tapé (`joins`)             | Admins du groupe                                             | Chacun écrit le sien ; supprimé par soi-même ou un admin.                                                                                                                                                                                                                                                                                                                          |
| Indisponibilités                | Membres du groupe ; chacun lit toujours les siennes          | Chacun ajoute les siennes s'il est membre, et supprime les siennes à tout moment (même après avoir quitté le groupe). Un admin peut aussi supprimer celles des autres (retrait d'un membre, suppression du groupe).                                                                                                                                                                |

> Les règles **valident aussi les données** écrites :
>
> - profil : nom de 100 caractères maximum, e-mail identique à celui du compte connecté (personne ne peut se faire passer pour quelqu'un d'autre dans une liste de membres), photo venant uniquement de Google ou Facebook, aucun champ inconnu ;
> - groupe : nom de 1 à 100 caractères, seuil entre 1 et 1000, code de 12 lettres ou chiffres maximum, aucun champ inconnu ;
> - indisponibilité : un seul document par membre et par jour (`AAAA-MM-JJ_userId`), avec seulement `userId` et `dateStr`.
>
> Seuls les champs modifiés sont vérifiés : une valeur enregistrée avant ces règles ne bloque pas les écritures suivantes.

> Les règles sont testées dans l'émulateur Firestore ([`rules-tests/`](rules-tests/firestore.rules.test.mjs), `npm run test:rules`) : profils et groupes impossibles à lister, groupe illisible pour un non-membre, impossible de rejoindre sans le bon code, etc.
>
> Les groupes créés avant la collection `joinCodes` y sont ajoutés automatiquement la première fois qu'un de leurs admins ouvre l'application. D'ici là, leur code ne fonctionne pas.

> Les règles sont **publiées automatiquement** par GitHub Actions quand `firestore.rules` change sur `main` (voir [Publication des règles Firestore](#publication-des-règles-firestore)). Inutile de les copier dans la console.

---

## Limites connues et prochaines étapes

**Limites actuelles**

- Quand un membre est retiré, le groupe reste dans sa liste personnelle (`groupIds`), parce que seul lui peut modifier sa fiche. L'application ignore simplement les groupes dont il n'est plus membre.
- De même, quand un groupe est supprimé, il reste dans la liste personnelle des autres membres. L'application ignore les groupes qui n'existent plus.
- On ne peut pas encore envoyer sa propre photo : seule celle du compte Google est utilisée.
- Les e-mails de connexion partent de `noreply@<projet>.firebaseapp.com` et peuvent arriver dans les spams.

**Prochaines étapes envisagées**

- Relier un nom de domaine (OVH) au site Netlify.
- Publier l'appli sur l'App Store et Google Play avec Capacitor (après le choix du nom et du domaine).
- Envoyer sa propre photo de profil (Firebase Storage).

---

## Développement

### Configurer la connexion par lien e-mail

1. Dans la console Firebase, Authentication > Sign-in method > **Adresse e-mail/Mot de passe** : activer, puis activer aussi **Lien envoyé par e-mail (connexion sans mot de passe)**.
2. Dans Authentication > Settings > **Domaines autorisés** : vérifier que `localhost` et le domaine du site (Netlify, puis le nom de domaine) y sont.
3. Facultatif : dans Authentication > Templates, choisir le français comme langue des e-mails.

### Configurer la connexion Facebook (masquée pour l'instant)

1. Sur [Meta for Developers](https://developers.facebook.com/apps), créer une app de type « Authentifier et demander des données aux utilisateurs avec Facebook Login ».
2. Copier l'**ID de l'app** et la **clé secrète** (Paramètres > Paramètres généraux).
3. Dans la console Firebase, Authentication > Sign-in method > **Facebook** : activer, coller l'ID et la clé, puis copier l'**URI de redirection OAuth** affichée.
4. Dans Meta, Facebook Login > Paramètres : coller cette URI dans **URI de redirection OAuth valides**.
5. Tant que l'app Meta est en mode développement, seuls les comptes ajoutés comme testeurs peuvent se connecter. Pour l'ouvrir à tous, dans Meta, Paramètres de l'app → Général : renseigner l'**URL de la politique de confidentialité** (`https://<site>/confidentialite`) et l'**URL des instructions de suppression des données** (`https://<site>/suppression-des-donnees`), puis passer l'app en mode **Live**.
6. Le responsable et l'e-mail de contact affichés sur ces deux pages sont dans [`src/app/legal/legal-info.ts`](src/app/legal/legal-info.ts).

### Icônes

- `public/favicon.svg` : icône de l'onglet (calendrier recadré sur fond arrondi), avec `public/favicon.ico` (16, 32 et 48 px) pour les anciens navigateurs.
- `public/apple-touch-icon.png` (180 px), `public/icon-192.png` et `public/icon-512.png` : icônes pour l'ajout à l'écran d'accueil (iPhone et Android), déclarées dans `public/manifest.webmanifest`.

### Appli installable (PWA)

- Service worker Angular (`@angular/service-worker`), activé seulement dans le build de production : `serviceWorker` dans `angular.json`, configuration dans [`ngsw-config.json`](ngsw-config.json) (fichiers de l'appli téléchargés d'avance, images à la demande). Les requêtes Firebase ne passent pas par le cache.
- [`pwa.service.ts`](src/app/core/services/pwa.service.ts) : installation (`beforeinstallprompt`, détection de l'iPhone et du mode appli) et mises à jour (`SwUpdate`).
- Netlify sert `ngsw-worker.js` et `ngsw.json` sans cache (`no-cache`), sinon les mises à jour n'arriveraient jamais ; seuls les fichiers à empreinte (`main-*.js`, `chunk-*.js`, `styles-*.css`) sont gardés un an.
- `ng serve` n'active pas le service worker : pour le tester, servir le dossier `dist/` après `npm run build`.

### Lancer le projet

```bash
npm install
npm start          # serveur de dev sur http://localhost:4200/
```

Si le port 4200 est déjà pris : `npx ng serve --port 4201`.
Si les modifications n'apparaissent pas dans le navigateur, relance le serveur avec `--no-hmr`.

### Commandes utiles

| Commande               | Rôle                                                         |
| ---------------------- | ------------------------------------------------------------ |
| `npm run build`        | Build de production dans `dist/`                             |
| `npm test`             | Tests unitaires (Vitest)                                     |
| `npm run lint`         | Lint (ESLint)                                                |
| `npm run format`       | Formate le code (Prettier)                                   |
| `npm run format:check` | Vérifie le formatage                                         |
| `npm run test:rules`   | Teste les règles Firestore dans l'émulateur (Java 21 requis) |

### Mise en ligne (Netlify)

Le site est hébergé sur Netlify, configuré par [`netlify.toml`](netlify.toml) :

- Netlify lance `npm run build` (Node 22) et publie `dist/simple-shared-calendar/browser`. L'application tourne entièrement dans le navigateur (pas de rendu côté serveur), ce qui évite le module Angular de Netlify prévu pour le rendu serveur.
- Toutes les adresses de l'application renvoient vers `index.html`, pour qu'un lien direct ou un rechargement fonctionne.
- En-têtes de sécurité sur toutes les pages : le site ne peut pas être affiché dans le cadre d'un autre site (`X-Frame-Options`), pas d'interprétation de type de fichier (`nosniff`), `Referrer-Policy`, `Permissions-Policy` (ni caméra, ni micro, ni position) et HTTPS imposé (`Strict-Transport-Security`).
- Une politique de contenu (`Content-Security-Policy`) limite ce que le navigateur accepte : scripts du site et de la connexion Google uniquement, connexions vers Firebase uniquement, images du site et des photos Google ou Facebook, aucun affichage dans le cadre d'un autre site. Elle a d'abord tourné en mode rapport seulement : les seuls écarts venaient d'extensions du navigateur. En cas de problème, renommer l'en-tête en `Content-Security-Policy-Report-Only` dans `netlify.toml` la repasse en simple rapport.
- Pour que cette politique soit possible, le build n'insère pas le CSS critique dans la page (`inlineCritical: false` dans `angular.json`) : Angular ajoutait sinon un attribut `onload` que la politique bloquerait (site sans styles).
- Chaque merge sur `main` met le site à jour, et chaque PR a sa propre adresse de prévisualisation.
- L'adresse du site doit figurer dans Firebase, Authentication → Settings → **Authorized domains**, sinon la connexion est refusée. Idem pour un futur nom de domaine.
- Les règles Firestore ne sont pas déployées par Netlify, mais par GitHub Actions (voir ci-dessous).

### Intégration continue

À chaque pull request vers `main`, GitHub Actions vérifie le formatage, le lint, le build et les tests ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

### Publication des règles Firestore

[`.github/workflows/firestore-rules.yml`](.github/workflows/firestore-rules.yml) publie `firestore.rules` sur le projet Firebase (défini dans [`.firebaserc`](.firebaserc) et [`firebase.json`](firebase.json)) :

- à chaque fois : tests des règles dans l'émulateur Firestore ; s'ils échouent, rien n'est publié ;
- sur une PR qui modifie les règles : vérification qu'elles compilent, sans rien publier ;
- après un merge sur `main` qui modifie les règles : publication ;
- à la demande : onglet Actions → « Règles Firestore » → **Run workflow**.

Il a besoin d'un compte de service Google Cloud, à créer une seule fois :

1. Dans la [console Google Cloud](https://console.cloud.google.com/iam-admin/serviceaccounts?project=simple-shared-calendar-96c24), IAM et administration → Comptes de service → **Créer un compte de service** (par exemple `github-rules`).
2. Lui donner les rôles **Administrateur des règles Firebase** (Firebase Rules Admin) et **Consommateur Service Usage** (Service Usage Consumer).
3. Dans le compte créé, onglet Clés → Ajouter une clé → **JSON** : un fichier est téléchargé.
4. Sur GitHub, Settings → Secrets and variables → Actions → **New repository secret** : nom `FIREBASE_SERVICE_ACCOUNT`, valeur = tout le contenu du fichier JSON. Supprimer ensuite le fichier de l'ordinateur.

Pour publier à la main depuis son ordinateur : `npx firebase-tools login` puis `npx firebase-tools deploy --only firestore:rules`.

### Organisation du code

```
src/app/
  core/            services Firebase (groupes, utilisateurs, indisponibilités), garde d'authentification
  layout/          menu latéral (shell) et en-tête de page
  groups/          accueil, créer un groupe, rejoindre un groupe
  home/            calendrier d'un groupe
  settings/        mon profil, gérer le groupe
  signin/          connexion
```

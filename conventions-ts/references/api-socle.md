# API maison — le socle

> Lu à la création d'une API et avant de toucher à son socle (stack, `trpc.ts`, organisations,
> auth, serveur, journal et Sentry, jobs, fichiers, tests de structure, générateur), sur renvoi de
> `profils/api.md`, qui porte les règles de tous les jours. Les organisations, les jobs et les
> fichiers ne se posent que si l'app en a. Une app Next y lit § Organisations, § Auth, § Jobs et
> § Fichiers, sans Hono ni tRPC (`profils/next.md`).

**Quand** : dès qu'un client qui n'est pas un serveur lit les données, donc pour toute app
mobile ; un site Next seul client de sa base la lit sans API (`profils/next.md`). Elle tourne sur le VPS,
pas sur Workers.

## La stack

| Rôle | Outil | Pourquoi |
| --- | --- | --- |
| Serveur HTTP | Hono sur Node (`@hono/node-server`) | porte l'auth et tRPC par la `Request` standard (`auth.handler(c.req.raw)`, `@hono/trpc-server`), sans adaptateur |
| Contrat | tRPC v11 | le contrat typé le plus utilisé ; types de bout en bout, sans génération |
| Jobs, si l'app en a | pg-boss | file et cron dans la base de l'API, sans Redis (§ Jobs) |

- La base et l'auth (Drizzle, `pg`, Better Auth) : `references/base.md`.
- Montent ensemble, à la dernière de leur ligne : les `@trpc/*` (peers exacts) ; `better-auth`,
  `@better-auth/*` et le CLI `auth`, qui publient souvent des correctifs de sécurité.
- Node : une LTS encore maintenue (Active ou Maintenance :
  https://nodejs.org/en/about/previous-releases), 24.12 au moins (§ Serveur), la même dans
  `.nvmrc` et l'image.

| On ne fait pas | Pourquoi |
| --- | --- |
| oRPC | le même service que tRPC, en moins répandu |
| NestJS | décorateurs et injection : plus de code par endpoint, pour une structure que tRPC et les verrous donnent |
| REST à la main (Hono seul, Express) | rien ne type le contrat entre l'app et l'API |
| Cache serveur (Redis, Valkey) | une instance : le cache vit dans l'app ; le débit et les files, en base |
| MFA par défaut | l'OTP par mail suffit ; un client qui l'exige l'ajoute (plugin `twoFactor`) |
| Certificate pinning | il casse à la rotation des certificats ; l'OWASP le déconseille |
| Attestation de l'app (App Attest, Play Integrity) | seulement sur un abus constaté |
| OpenTelemetry | Sentry suffit ; il ne sert qu'avec un pipeline à soi |

## Le monorepo

```text
apps/
├── mobile/      l'app Expo (profils/expo.md)
└── api/         Hono : monte Better Auth, tRPC, la santé et les webhooks, rien d'autre
packages/
├── api/         tRPC : l'arbre de profils/api.md § Squelette
├── auth/        config Better Auth, serveur seulement (l'app crée son client)
├── db/          schéma Drizzle, client, migrations SQL commitées
└── validators/  au premier schéma Zod lu par l'app et par l'API (formulaire et input)
```

- `packages/validators` naît au premier schéma que l'app et l'API lisent tous les deux, et
  n'importe jamais `packages/db` (l'app le lit).
- Les imports d'un paquet du serveur sont relatifs, en `.ts` (pas de bundle : § Serveur), jamais
  l'alias `@/`, que le client qui importe ses types résoudrait chez lui.

## Le socle tRPC

```ts
// packages/api/src/trpc/trpc.ts — `t` reste privé : en sortent le routeur, ces bases et `TRPCError`
const t = initTRPC.context<Context>().create({ transformer: superjson, errorFormatter })
export const createTRPCRouter = t.router
const versioned = t.procedure.use(requireAppVersion)              // 412 sous la version minimale
export const publicProcedure = versioned                          // listée dans PUBLIC (§ Tests de structure)
export const protectedProcedure = versioned.use(requireSession)   // 401, pose ctx.actor
export const orgProcedure = protectedProcedure.use(requireMember) // 403, ajoute l'org et le rôle à ctx.actor

// packages/api/src/features/posts/create.ts — une procédure, l'export d'après sa clé
export const postsCreate = protectedProcedure
  .input(createPostSchema)
  .mutation(({ ctx, input }) => createPost(ctx.db, ctx.actor, input))

// packages/api/src/features/posts/posts.router.ts — l'assemblage seul
export const postsRouter = { list: postsList, create: postsCreate } satisfies TRPCRouterRecord
```

- **Le contexte lit la session sans jamais refuser** (`auth.api.getSession({ headers })`) : le
  refus vient du middleware de la base (https://trpc.io/docs/server/authorization). Une panne de
  cette lecture lève, donc 500 : un 401 déconnecterait l'app pour une base qui tousse.
- **`errorFormatter`** : en prod, le message d'une `INTERNAL_SERVER_ERROR` est remplacé par un
  générique (tRPC ne masque rien de lui-même, vu sur @trpc/server 11 :
  https://trpc.io/docs/server/error-handling).
- **La version minimale de l'app** : l'app native envoie sa version à chaque requête (en-tête
  `x-app-version`, `nativeApplicationVersion` d'`expo-application`) dès le premier binaire soumis
  aux stores ; `requireAppVersion` la compare à `MIN_APP_VERSION` (env) et lève
  `PRECONDITION_FAILED` en dessous ; l'app affiche un écran de mise à jour qui ne se ferme pas.
  Sans en-tête (le web, toujours à jour) ou sans `MIN_APP_VERSION` : rien, donc un binaire sans
  en-tête ne se bloque jamais. `MIN_APP_VERSION` ne passe jamais au-dessus de la version
  disponible à tous sur les deux stores (review faite, déploiement progressif à 100 %) : hors du
  déploiement, la mise à jour n'existe pas pour l'utilisateur bloqué.
- Le transformer (superjson) se choisit au départ et ne change plus : une app installée sans lui
  casse. Une majeure de tRPC ou du transformer est une rupture du fil, livrée avec la version
  minimale relevée, sauf preuve qu'un client de l'ancienne majeure passe.
- **Une limite de débit par procédure** est un middleware tRPC sur sa base, jamais un middleware
  Hono posé sur un chemin : un lot (`/api/trpc/a,b?batch=1`) y échappe ; sa clé : l'utilisateur,
  sinon l'IP de confiance. `maxBatchSize` borne la taille d'un lot, et le `maxItems` du lien de
  l'app vaut le même nombre, une constante partagée, jamais baissée : au-delà, tout le lot rend
  400, et une app installée garde son `maxItems`. Jamais sur une procédure que l'app rejoue hors
  ligne : son 429 lui ferait jeter le geste ; la limite de concurrence la borne.
- **Une limite de concurrence par compte**, middleware de la base protégée, avant celui qui ouvre la
  transaction (le contexte a déjà lu la session) : au plus N procédures en cours par compte, N bien
  sous le `max` du pool (4 pour 10) ; les suivantes attendent dans une file bornée en taille,
  au-dessus de la plus grosse rafale qu'un écran envoie (un appel par ligne d'une liste en fait
  autant que de lignes), et en durée, sous le `timeout()` de la requête : `timeout()` rend 504
  sans arrêter le handler, qui s'exécuterait après la réponse. Au-delà de l'une ou l'autre borne, `SERVICE_UNAVAILABLE` et `Retry-After`. Une attente
  dont la requête est abandonnée (son `signal`) sort de la file ; le `finally` ne rend que les
  places en cours. Elle lève une erreur à elle (une classe, en `cause` de la `TRPCError`), que
  l'`onError` et le journal reconnaissent, jamais par le code : un 503 levé par une feature reste
  une panne. En mémoire : une instance. Sans elle, un compte qui boucle prend toutes les connexions
  du pool et fait attendre les autres ; un débit compté par IP (Cloudflare Free) ne la remplace pas.
  Jamais 429 : un client hors ligne tient un 4xx pour définitif et jette le geste qu'il gardait en
  file, un 503 est transitoire (https://www.rfc-editor.org/rfc/rfc9110#section-15.6.4).

## Organisations

Si l'app en a ; sinon le propriétaire d'un objet est `actor.userId`.

- **L'app envoie l'org à chaque appel** (en-tête `x-organization-id`) ; `orgProcedure` relit
  l'appartenance en base (`member`, active) et pose `orgId` et `role` sur `ctx.actor` ; absente,
  mal formée ou sans appartenance : `FORBIDDEN`. Pas l'org active de la session
  (`session.activeOrganizationId`) : deux onglets ne se changent pas l'org l'un à l'autre, et
  le serveur ne tient aucun état d'org à resynchroniser. Chaque appel du plugin passe
  `organizationId` (`listMembers`, `getFullOrganization`) : sans lui, il se replie sur l'org
  active de la session, la seule que lit `getActiveMember` (vu sur better-auth 1.7).
- Ce qui reste à l'utilisateur quelle que soit l'org (son profil, la liste de ses organisations)
  garde `protectedProcedure`. Un accès hors org (admin plateforme) : sa base à part et une ligne
  d'audit par geste.
- Tables, invitations et rôles : le plugin `organization` de Better Auth (`organization`,
  `member`, `invitation`).
- Une base de permission vérifie une permission (`requirePermission({ member: ['update'] })`)
  contre les rôles du contrôle d'accès du plugin (`ac`), pour chacun des rôles de
  `ctx.actor.role`, qui se cumulent, séparés par des virgules (`admin,member`) ; sans
  `hasPermission`, qui relit le membre que `orgProcedure` vient de lire (vu sur better-auth 1.7 ;
  les rôles d'`ac` seulement, pas ceux de `dynamicAccessControl`, lus en base). Un test tient les
  droits : chaque procédure d'une base de permission, appelée par un `member` sans elle, rend
  `FORBIDDEN` (API5:2023).
- Une app sur invitation garde l'inscription ouverte : une invitation ne crée pas de compte et
  son acceptation exige une session ; `databaseHooks.user.create.before` refuse une adresse sans
  invitation en attente (vu sur better-auth 1.7).

## Auth

Pour une API et pour une app Next ; une ligne propre à l'une nomme Hono, Next ou Expo.

- **La connexion : un code par mail (`emailOTP`), jamais de mot de passe** : ni
  `emailAndPassword` (refusé par le lint `conventions-ts/mot-de-passe`, en `api` et en `next`),
  ni `/sign-in/email` dans la liste blanche ; le compte de review des stores passe aussi par un
  code (ci-dessous).
- `advanced.database.generateId: 'uuid'` avant le premier `generate` : Better Auth écrit des ID en
  texte par défaut, et une FK vers une PK `uuid` casserait.
- Schéma : `pnpm dlx auth@<version de better-auth> generate` (le CLI suit sa ligne ;
  `@better-auth/cli` est déprécié), puis `drizzle-kit generate` et `migrate`.
- Next : `app/api/auth/[...all]/route.ts` n'exporte que les méthodes des routes ouvertes
  (`export const {POST} = toNextJsHandler(auth)` pour l'OTP ; la fonction en rend cinq). La connexion passe par cette route, jamais par
  une Server Action : la limite de débit ne vit que dans le routeur HTTP de Better Auth, et
  `auth.api` lui échappe (vu sur better-auth 1.7).
- Hono : monté sur `/api/auth/*`, avant tRPC.
- Hono, dès que l'app tourne en web, dev et e2e compris (`expo start --web` est une autre
  origine) ; une app native seule n'envoie ni `Origin` ni cookie de navigateur :
  - CORS enregistré avant les routes, sur `/api/auth/*` et `/api/trpc/*` (l'app web y envoie son
    cookie), origine explicite, `credentials: true`, la même origine dans `trustedOrigins`, et
    `exposeHeaders: ['Retry-After', 'X-Retry-After']` : sans lui, l'app web lit `null` à la place
    du délai (vu sur hono 4.13) ;
  - `csrf({ origin })` sur `/api/trpc/*`, avec l'origine du CORS. Il refuse un formulaire envoyé
    d'un autre site, que le CORS laisse partir ; Better Auth vérifie déjà l'origine de ses
    propres routes (vu sur hono 4.13 et better-auth 1.7).
- Hono, une app web déployée : la même origine que l'API (proxy inverse), sinon le même domaine
  parent (`app.` et `api.`) : Safari (ITP) bloque le cookie d'un autre site.
- Expo : plugin `expo()` côté serveur ; `trustedOrigins` porte `<scheme>://` ; `exp://`, le
  plugin l'ajoute en dev, jamais à la main (vu sur @better-auth/expo 1.7).
- L'app crée son client : `createAuthClient` de `better-auth/react`, avec, sur Expo,
  `expoClient({ scheme, storagePrefix, storage: SecureStore })`, et les plugins client
  (`emailOTPClient` ; `organizationClient` avec des organisations) ; les champs du serveur par `inferAdditionalFields<typeof auth>()`, `auth`
  importé en type.
- OTP par mail : plugin `emailOTP`, l'envoi par `sendVerificationOTP`. Il crée le compte
  inconnu : l'inscription est ouverte, sauf `disableSignUp: true`. Seul le code de connexion
  (`type === 'sign-in'`) s'envoie, filtré deux fois : dans `sendVerificationOTP`, que d'autres
  routes appellent par `auth.api`, et dans `hooks.before`, avant que la route n'écrive son code.
  Sans ce second filtre, la route rend 200 sans mail, l'envoi compte pour servi, et un tiers
  bloque l'adresse sans qu'elle reçoive rien (vu sur better-auth 1.7).
- Durées écrites dans la config : l'OTP `expiresIn: 600` au plus (10 min, ASVS), et
  `resendStrategy` : `rotate` (le défaut) tient les 10 min, `reuse` prolonge le code à chaque
  renvoi (vu sur better-auth 1.7). Il est stocké chiffré (`storeOTP: 'encrypted'` ; en clair
  par défaut) : haché (SHA-256 sans sel), un code à 6 chiffres se retrouve en un million
  d'essais par qui lit la base (https://better-auth.com/docs/plugins/email-otp, vérifié le
  2026-11-28). La session : `expiresIn` de 30 jours (sa durée totale ; NIST SP 800-63B-4
  § 2.1.3 ; 7 par défaut) et `disableSessionRefresh: true` : Better Auth ne la prolonge
  plus, ni `updateAge` ni la lecture (`/get-session`), et elle meurt à `createdAt + expiresIn` ;
  pas de plafond écrit à côté, ni dans `requireSession` ni dans un hook (vu sur better-auth
  1.7.26, `api/routes/session.mjs`). Better Auth ne purge pas les sessions expirées : un job les
  purge (§ Jobs), sinon une session jamais relue garde en base son IP et son user agent.
  Pas de `session.cookieCache` : une session révoquée resterait valide jusqu'à son `maxAge`.
- Le secret : `min(32)` dans le schéma d'`env.ts` (Better Auth ne fait qu'avertir en dessous) ;
  le cookie de session ne se vérifie qu'avec le secret courant, donc une rotation déconnecte tout
  le monde (vu sur better-auth 1.7).
- **Les routes de Better Auth en liste blanche**, les chemins que l'app appelle ou qu'ouvre un
  lien d'un mail (`/delete-user/callback`) : la fabrique d'auth (`createAuth()`) enveloppe
  `auth.handler`, qu'Hono et `toNextJsHandler` appellent ; un chemin exact hors de la liste,
  normalisé par `URL`, y rend 404 avant Better Auth. Pas dans un hook `before` : les hooks jouent
  aussi pour `auth.api`, que la liste ne vise pas. La même enveloppe répond, sur
  `/sign-in/email-otp`, `TOO_MANY_ATTEMPTS` et `OTP_EXPIRED` comme `INVALID_OTP` : leur statut
  dirait que l'adresse a un compte, et un hook `after` change le corps, pas le statut. Pas
  `disabledPaths`, une liste noire : chaque plugin, chaque version ajoute des routes
  (`/list-sessions` rend le jeton des autres sessions du compte, vu sur better-auth 1.7). Le test
  parcourt les endpoints de la lib (le `path` de chaque entrée d'`auth.api`) : 404 pour chacun
  hors liste, et chaque chemin de la liste encore présent ; une route qu'une montée ajoute reste
  fermée, une route retirée rougit.
- Rate limit intégré, sur les routes d'auth : `storage: 'database'` (en mémoire, il se perd au
  redémarrage). Il compte par IP et par chemin, et lit `X-Forwarded-For`,
  que le client forge : `ipAddressHeaders` nomme l'en-tête que le proxy écrase
  (`cf-connecting-ip` derrière Cloudflare), et le port de l'API n'écoute que le proxy (vu sur
  better-auth 1.7). Il ne compte rien par adresse : un plafond d'envois par adresse et par heure,
  compté en base, avant l'envoi.
- Le plafond d'envois et le compteur d'échecs (ci-dessous) suivent le même interrupteur que la
  limite intégrée, `NODE_ENV=production`, celui de toute instance déployée : hors prod, ils
  casseraient un e2e qui se reconnecte sans rien protéger ; la fabrique d'auth prend
  l'interrupteur en option, que leur test sur base pose. Le plafond et le refus
  au-delà du seuil vivent dans `hooks.before` ; l'incrément et la remise à zéro dans
  `hooks.after`, sur `ctx.context.returned` (une `APIError`) et `ctx.context.newSession`.
- **Un compteur d'échecs OTP par adresse**, qu'un code neuf ne remet pas à zéro (NIST SP
  800-63B-4 § 3.1.3.2 ; son § 3.2.2 borne à 100 les échecs consécutifs, sans fenêtre, la règle
  s'en inspire : https://pages.nist.gov/800-63-4/sp800-63b.html) : `allowedAttempts` (3 par
  défaut) ne borne que les essais d'un code, et chaque envoi en rouvre trois (vu sur better-auth
  1.7). Seul compte l'échec sur un code envoyé (faux ou expiré) : sans code, rien ne se devine, et
  compter ces échecs laisserait un tiers bloquer une adresse sans fin, sans qu'un mail parte.
  Au-delà de 20 échecs sur 24 h glissantes, l'envoi et la vérification rendent 429 et
  `X-Retry-After` ; une connexion réussie remet à zéro. Le compteur s'incrémente en une requête
  SQL atomique, sur chaque route qui compare un code (`/sign-in/email-otp`,
  `/email-otp/check-verification-otp`, et les autres types que la liste blanche ouvre). Il vit
  dans la table `verification` de Better Auth (son `expiresAt`, qu'elle purge), sans table à soi.
  Le prix : bloquer une adresse exige de lui faire envoyer des codes, que le plafond d'envois
  borne et que la victime reçoit.
- Expo : **le compte se supprime depuis l'app** (Apple et Google Play l'exigent), par
  `user.deleteUser.enabled` et son `beforeDelete`, ou par une procédure qui exige une session de
  moins de 24 h (le `freshAge` de la route, qu'une procédure ne reçoit pas), sinon `FORBIDDEN` :
  une session restée ouverte sur un téléphone prêté ne suffit pas ; l'un ou l'autre règle ce
  que le compte laisse : une org dont il est le seul owner, ses fichiers, ses jobs.
- Expo : **un compte de test pour la review des stores** (Apple et Google Play l'exigent) : une
  adresse posée par env (`REVIEW_EMAIL`), avec ses données de démo ; `generateOTP` lui rend un
  code fixe (`REVIEW_OTP`, un secret) et `sendVerificationOTP` ne lui envoie rien : Google veut des
  identifiants réutilisables qui passent l'OTP
  (https://support.google.com/googleplay/android-developer/answer/15748846), Apple un compte qui
  n'expire pas.
- La connexion, que Better Auth sert hors de toute procédure, écrit sa ligne d'audit par son
  hook `after` (`hooks.after`, vu sur better-auth 1.7).
- Pas le plugin `bearer` : la doc le réserve aux API sans cookies.

## Serveur

- Routes : `/api/auth/*`, `/api/trpc/*` (`@hono/trpc-server`), `/health`, les webhooks ; tout le
  reste est une procédure. `/health` dit que le process répond, sans lire la base : c'est la
  sonde du conteneur (`healthcheck`), que le déploiement attend et que l'alerte lit ; sondée sur
  la base, une base lente bloquerait un déploiement et accuserait l'API. La base se sonde à part (`/health/db`, `select 1`), par le monitoring. Aucune autre route ne sert de
  sonde. Middlewares : `cors`, `bodyLimit`, `requestId({ headerName: '' })` (sans lui, il reprend
  le `X-Request-Id` du client, vu sur hono 4.13), `secureHeaders` avec
  une CSP fermée (`default-src 'none'; frame-ancestors 'none'` : il n'en pose aucune), et
  `Cache-Control: no-store` sur `/api/*` : une réponse authentifiée ne se garde nulle part (OWASP
  API8:2023).
- **Tout est borné dans le temps.** La requête : `timeout(ms, () => new HTTPException(504))` de
  `hono/timeout` sur `/api/*` (https://hono.dev/docs/middleware/builtin/timeout), au-dessus du
  délai SQL : Node ne borne pas un handler (`server.timeout` vaut 0 :
  https://nodejs.org/api/http.html). Une exception neuve à chaque fois : celle par défaut est un
  seul objet pour tout le process, que Sentry écarte une fois capturé, et un seul 504 lui
  arriverait (vu sur hono 4.13 et @sentry/core 11). Le pool de l'API porte `statement_timeout`
  (10 s), `idle_in_transaction_session_timeout` (10 s) et `connectionTimeoutMillis` (5 s), que
  `pg` ne pose pas ; pas celui de pg-boss, dont les jobs durent plus. Un appel sortant :
  `profils/api.md` § Accès aux données.
- Une action qui coûte (mail, push, URL d'envoi de fichier) a un plafond par propriétaire et par
  jour, compté en base ; au-delà, `TOO_MANY_REQUESTS` (OWASP API4:2023).
- `NODE_ENV` exigé par le schéma d'`env.ts`, `production` sur le VPS : sans lui, tRPC renvoie la
  pile d'appels, et le rate limit de Better Auth comme Sentry sont coupés.
- **Le journal : pino**, dans le module de § Observabilité. Un logger enfant par requête porte
  l'identifiant de `requestId()`, l'utilisateur et l'org en ID seulement ; jamais une valeur
  SQL, un en-tête, un corps ni une adresse. Une
  `DrizzleQueryError` recopie les valeurs de la requête dans son message (`params: …`, vu sur
  drizzle-orm 0.45 ; en 1.0, seulement avec `paramsInErrors`), et sa `cause`, l'erreur de `pg`,
  dans `detail` et `where` (`Key (email)=(…) already exists`), et dans son `message` pour un
  `22P02` : le journal n'en garde que le `code`, le même nettoyage sert le journal et le
  `beforeSend` de Sentry.
- Un webhook vérifie sa signature sur le corps brut (`await c.req.text()`), avant tout parse.
- **Pas de build** : Node exécute le TypeScript tel quel (`node --import ./src/instrument.ts
  src/index.ts`, stable depuis Node 24.12 : https://nodejs.org/api/typescript.html), ni bundle ni
  `tsx`. Aucun `.ts` sous `node_modules` : l'image copie les paquets du workspace hors de lui.
  Elle tourne sans root.
- Arrêt propre, un seul sur `SIGTERM` et `SIGINT` (une garde : un second `pool.end()` rejette) :
  `server.close()` et `boss.stop()` en parallèle, `server.closeAllConnections()` à l'échéance du
  délai des requêtes (`close()` laisse ouverte une connexion keep-alive que le proxy réutilise),
  puis `pool.end()`, `closeSentry()` et `process.exit(0)`. Les requêtes et les jobs en cours
  (30 s au plus, vu sur pg-boss 12) finissent ensemble, puis le pool ferme, puis Sentry vide sa
  file (sans lui, les derniers événements se perdent).
- Le compose de l'API porte `stop_grace_period: 40s`, au-dessus de cet arrêt : Docker tue à 10 s
  par défaut, et un job coupé resterait `active` 15 min avant sa relance (vérifié le 2026-11-14).

## Observabilité

- **Un seul chemin vers le journal et Sentry : `packages/api/src/lib/observability/`**, exporté
  par un sous-chemin (`@<scope>/api/observability`) : le logger (§ Serveur), l'init de Sentry,
  `reportError(error, contexte)`, qui journalise, retire les valeurs sensibles, puis capture, et
  `closeSentry`. Un second `lib/observability/`, dans un autre paquet, le lint ne le voit pas :
  la relecture le refuse.
  - `apps/api` l'importe : `src/instrument.ts`, chargé par `node --import`, appelle son init
    (`@sentry/node`, avant que Hono ne se charge) ; puis l'`onError` de Hono, le logger,
    `closeSentry` à l'arrêt.
  - Un paquet plus bas ne l'importe jamais (`packages/api` importe `db`, l'inverse ferait un
    cycle) : `packages/db` reçoit un rappel de qui crée le pool (`createPool(url, { onError })`),
    `packages/auth` lève vers l'`onError` de Hono (`onAPIError: { throw: true }` ; sans lui,
    Better Auth avale ses erreurs, vu sur better-auth 1.7).
- `reportError` n'est appelé que par :
  - l'`onError` du handler tRPC, pour tout statut ≥ 500 (`getHTTPStatusCodeFromError`), pas
    l'`INTERNAL_SERVER_ERROR` seul : un 503 levé est aussi une panne, sauf celui de la limite
    de concurrence (§ Le socle tRPC), un refus ;
  - l'`onError` de Hono, pour les routes hors tRPC, Better Auth compris, au même seuil (≥ 500 :
    une `HTTPException` 4xx est un refus) ;
  - les jobs (§ Jobs) ;
  - un `catch` qui avale une erreur pour continuer (un rollback, un envoi de mail).
- **Les refus vont au journal, pas à Sentry** : une ligne par requête (chemin, statut, durée,
  user et org en ID), et l'`onError` de tRPC journalise en `warn` chaque refus (401, 403, 429,
  le 503 de la limite de concurrence),
  qu'un lot cache derrière son statut. Une connexion ratée, un droit refusé ou une rafale se
  retrouvent ainsi (ASVS 16.3).
- **Chaque événement porte son contexte**, posé par le module sur le scope de la requête :
  `setUser({ id })`, les tags `org_id`, `request_id`, `app_version` et `trpc.path` (toutes les
  erreurs tRPC partagent la transaction de `/api/trpc/*`, nommée par sa route :
  `references/sentry.md` § Les traces). La `release` est le SHA du commit,
  `SENTRY_RELEASE` posé au build de l'image : sans elle, Sentry ne voit ni régression ni correctif
  livré. Un job tourne dans `withIsolationScope`, sinon son contexte déborde sur le suivant.
- Pas le paquet `@sentry/hono` : le SDK du runtime instrumente Hono depuis la 11.2
  (https://docs.sentry.io/platforms/javascript/guides/hono/), et son middleware ne voit pas une
  erreur de tRPC, dont `@hono/trpc-server` rend la réponse lui-même. L'`onError` de tRPC reste le
  seul point.
- Pas `trpcMiddleware`, qui capture aussi les refus et joint l'input selon `dataCollection` (vu sur
  @sentry/core 11). L'init : `references/sentry.md`.

## Jobs

- Un travail hors requête (envoi de push, purge, rappel planifié) : pg-boss (§ La stack), pas
  `pg_cron`, absent de l'image `postgres` officielle (vérifié le 2026-11-14).
- Push : Expo Push par défaut ; quand le projet refuse un sous-traitant américain de plus, FCM
  et APNs en direct (`getDevicePushTokenAsync` côté app).
- `packages/api/src/lib/jobs/jobs.ts` porte l'instance, sans import de feature, et son écouteur
  `boss.on('error', (e) => reportError(e))` : sans lui, une coupure de la base tue le
  process, routes HTTP comprises.
- `src/workers.ts`, comme `root.ts` les routeurs, exporte deux fonctions (vu sur pg-boss 12) :
  - `createQueues()` : `createQueue` puis `updateQueue`, avec les mêmes options (`retryLimit`,
    `retryBackoff`) : `createQueue` ignore celles d'une file qui existe, et `send` lève sur une
    file absente ;
  - `startWorkers()` : `boss.work` et `boss.schedule`. Chaque handler capture son erreur
    (`reportError`), puis la lève à nouveau : un job qui échoue ne prévient personne
    d'autre, et l'erreur levée garde ses relances.
- Au démarrage : `await boss.start()`, `await createQueues()`, `startWorkers()`, puis `serve()`.
- **Le job naît dans la transaction de l'écriture qui le cause**, dans le `.data.ts`, qui porte
  aussi le nom de la file et le type de sa donnée :
  `boss.send(file, data, { db: fromDrizzle(tx, sql) })`. Annulée, pas de job ; validée, il part
  même si le process tombe juste après (vu sur pg-boss 12).
- **Le job porte des ID** (le propriétaire, `postId`), jamais l'objet ni une donnée
  personnelle : sa donnée reste en base 7 jours après la fin (vu sur pg-boss 12). Le handler
  (`<feature>.jobs.ts`) relit par une fonction du `.data.ts` qui prend le propriétaire du job à
  la place d'`actor`. Un travail sur tous les propriétaires (une purge) : une fonction du
  `.data.ts` nommée pour (`purgeExpired…`), que seul un `.jobs.ts` appelle.
- Une relance rejoue le job : son handler supporte de passer deux fois (une ligne marquée
  traitée).
- Le planifié : `boss.schedule(file, cron, data, { tz: 'Europe/Paris' })` ; sans `tz`, le cron
  suit l'UTC (vu sur pg-boss 12).
- Le test d'une mutation qui crée un job : le setup lance `boss.start()` et `createQueues()`,
  jamais `startWorkers()`, qui consommerait le job ; le test le lit par `boss.findJobs(file)` (vu
  sur pg-boss 12).

## Fichiers

- Le fichier ne passe pas par tRPC. Une procédure vérifie l'objet chez son propriétaire,
  **génère la clé** (`{propriétaire}/{domaine}/{id}/{uuid}`) et rend l'URL présignée
  (`@aws-sdk/s3-request-presigner`). L'app envoie au S3, puis confirme : une seconde procédure
  contrôle que la clé reçue est bien de celles générées pour cet objet et que le fichier existe
  (`HeadObject`), puis l'écrit sur la ligne. Écrite à la présignature, elle pointerait sur un
  fichier absent après un envoi raté.
- Le format d'envoi : `profils/expo.md` § Données.
- Quand la taille compte : une POST policy avec `content-length-range`
  (https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-HTTPPOSTConstructPolicy.html). Un PUT
  dont `content-length` est signé (`ContentLength` dans la commande, présent dans le
  `X-Amz-SignedHeaders` de l'URL) seulement après un test contre le S3 du projet : AWS ne
  l'écrit nulle part, c'est une déduction de sa règle de signature. Dans les deux cas, la
  procédure plafonne la taille que l'app annonce avant de signer. Le bucket porte sa règle
  CORS pour le web.

## Tests de structure

`packages/api/src/root.test.ts`, sans base, parcourt `appRouter._def.procedures` (chaque
procédure à plat, `posts.list` ; sans `lazy()` dans `root.ts`, dont les procédures n'y entrent
qu'une fois chargées) et vérifie d'abord que la liste n'est pas vide (vu sur @trpc/server 11) :

- **Le vocabulaire** : fautif, un nom dont le premier mot est `get`, `fetch` ou `all` (`getById`,
  pas `allocate`) ; un `list` ou `byId` dont `_def.type` n'est pas `query` ; un `create`, `update`
  ou `delete` qui n'est pas une `mutation`.
- **L'arbre** : chaque `features/**/<nom nu>.ts` hors de `lib/` a un seul export, nommé d'après
  son chemin, et c'est le même objet que `appRouter._def.procedures['<chemin>']` ; chaque
  procédure de la table a son fichier. Rougissent : une action orpheline, une procédure écrite
  dans le routeur, une clé qui ne suit plus son fichier.
- **L'accès** : chaque procédure, appelée par `createCaller` sans session ni input, rend
  `UNAUTHORIZED`, sauf une liste `PUBLIC` écrite dans le test. Rougissent : une procédure neuve
  sur `publicProcedure`, et une qui valide son input avant l'auth (`.input()` posé avant la base
  protégée), qui répondrait `BAD_REQUEST` à un inconnu.
- **L'isolation par feature** : chaque feature a, dans un de ses `*.db.test.ts`,
  `describe('<clé>, isolation en lecture')` et `… en écriture` ; un bloc sans objet entre dans
  la liste `SANS_ISOLATION` du test, avec sa raison.

`trpc/isolation.ts`, le registre, tenu par `trpc/isolation.test.ts` : chaque procédure y cite
`<fichier sous src/> › <titre du it>`, le test sur base qui prouve qu'elle reste dans l'org de
l'en-tête, ou, hors `orgProcedure` seulement, `exempt` et sa raison. Rougissent : une procédure
sans entrée, une entrée sans procédure, un titre absent ou qui ne tourne pas (`it.todo`,
`it.skip`, lus sur l'arbre de syntaxe). knip : `"!src/trpc/isolation.ts!"` dans le `project`.

## Le générateur

- **Au projet** : `plop` en devDependency, un `plopfile.mjs` à la racine,
  `export default (plop) => api(plop, { db: '@<scope>/db' })` (`api` de
  `@palatun/conventions-ts/plop`, ses options : sa JSDoc), et trois scripts :
  `new:feature` (`plop feature`), `new:procedure` (`plop procedure`) et `new:check`
  (`conventions-ts-new-check`), ce dernier dans `verif`.
- **Ce qu'il lit** : le code au Prettier `singleQuote: true` (les retouches cherchent `'`),
  `Actor` exporté par `trpc/trpc.ts`, et le registre en sections `// ── <feature>` séparées
  d'une ligne vide.
- Le SQL que plusieurs actions partagent remonte au `.data.ts` de la ressource.

## Le lint

- Sans preset Next ou Expo, poser avant `conventions()` `typescript-eslint`, `eslint-plugin-import`
  (`flatConfigs.typescript`) et `eslint-import-resolver-typescript`
  (`settings: { 'import/resolver': { typescript: true } }`) : sans plugin, le lint refuse de
  tourner ; sans résolveur, un import qu'il ne résout pas passe le verrou en silence.
- Un verrou se vise par un chemin : un fichier déplacé sans le suivre le perd, et le lint reste
  vert. Un déplacement prouve les siens : les règles actives de chaque fichier avant et après
  (`eslint --print-config <fichier>`), puis une violation volontaire par verrou, montrée rouge.

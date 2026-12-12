# Sentry : les erreurs, et les traces vers notre API

> Lu avant d'écrire ou de modifier `Sentry.init`, sur renvoi de `socle.md` § Avant un geste.

Les erreurs partout ; un échantillon de traces là seulement où une app parle à notre API
(`profils/api.md`), pour relier une erreur de l'app à sa requête :

```ts
Sentry.init({
  dsn: env.SENTRY_DSN,      // posé dans l'env de PROD seulement (hébergeur, EAS) ; absent = no-op
  enabled: process.env.NODE_ENV === 'production', // Expo : !__DEV__ — filet si un poste a le DSN
  dataCollection: { userInfo: false, cookies: false, httpBodies: [] /* … */ },
                             // SDK 11 (@sentry/nextjs, @sentry/node) : sendDefaultPii n'existe plus, et sans dataCollection le SDK collecte utilisateur,
                             // IP, cookies, en-têtes et corps. Objet complet, typé par `satisfies`, dans une constante
                             // partagée (SENTRY_DATA_COLLECTION). SDK encore sur core 10 (@sentry/react-native 8, vu sur
                             // core 10.78) : sendDefaultPii: false.
  // App et API maison seulement : tracesSampleRate: 0.1. Ailleurs, pas de clé : 0 n'éteint que
  // l'envoi, l'instrumentation tournerait quand même ; sans la clé, aucun span créé.
})
```

- **Les traces**, app et API maison :
  - Côté app, `tracePropagationTargets: [<URL de l'API>]` : par défaut, les en-têtes de trace
    partent vers tout hôte, S3 compris (vu sur @sentry/react-native 8). Le CORS de l'API, s'il
    liste ses en-têtes, porte `sentry-trace` et `baggage`.
  - Côté API, `databaseQueryData: false` dans `dataCollection` : sinon les spans emportent les
    valeurs des requêtes SQL (vu sur @sentry/core 11).
  - Côté API, une transaction porte sa méthode et sa route, le motif, jamais le chemin réel
    (`GET /api/trpc/*`) : sans instrumentation du framework, le span serveur ne porte que sa
    méthode, toutes les requêtes sous `GET` ou `POST` (vu sur @sentry/node 11). Le module
    d'observabilité le renomme (`updateSpanName` sur `getRootSpan(getActiveSpan())`), dès le
    routage ; les sondes (`/health`, un healthcheck) n'ont aucune transaction (`ignoreSpans` sur
    l'attribut `url.path`, en regex ancrée). Vérifié dans Sentry après la première mise en prod :
    les transactions groupées par nom.

- **Production seulement** : jamais de DSN dans un `.env` local : un poste qui l'a envoie dès qu'il lance un build de prod (`next build && next start` tourne en `production` et passe le filet `enabled`). Tester en local : ce build, le DSN posé dans le shell **au build** (`NEXT_PUBLIC_` est inliné) ; `next dev` n'envoie rien. Variante : un `if` autour de l'init quand d'autres branchements en dépendent.
- Hors de `dataCollection`, une clé absente est volontaire : ne rien ajouter. Replay et profiling
  sont opt-in : ne pas les ajouter suffit. Dans `dataCollection` (SDK 11), l'inverse : une clé
  absente collecte, chaque catégorie s'écrit.
- **`setUser({ id })`** — jamais email ni PII.
- API Node : le chargement de l'init, `references/api-socle.md` § Observabilité.
  - `onUnhandledRejectionIntegration({ mode: 'strict' })` : par défaut (`warn`), un rejet non
    géré est capturé mais le process continue, quand Node seul sort (vu sur @sentry/node 11.17).
- Ce qui remonte, les 5xx et l'inattendu, pas les refus : l'API, `references/api-socle.md`
  § Observabilité ; le web, `profils/next.md` § Rendu, erreurs et cache ; le mobile,
  `references/expo-socle.md` § Le client de query et le classifieur.

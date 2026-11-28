# Le profil expo — une app Expo Router (iOS, Android, web)

Les règles de l'app ; elles s'ajoutent à `socle.md` et se lisent comme lui. Pour monter
l'app ou régler son socle (clients de l'API et de query, navigation, auth, push, build) :
`references/expo-socle.md`, lu à ce moment-là. Ces fichiers sont ceux du paquet
`@palatun/conventions-ts`.

## Squelette

```text
src/
├── app/                  les routes seules : segments, layouts
├── features/<feature>/   <Feature>Screen.tsx, <entité>.queries.ts, puis components/ hooks/ lib/ __tests__/
├── components/           UI partagée par ≥ 2 features ; ui/ = primitives ; navigation/
├── hooks/                hooks partagés par ≥ 2 features
├── stores/               état client global (thème, préférences), jamais de données serveur
└── lib/                  helpers purs, enveloppes d'une lib : trpc, auth/, env, query-client, erreurs
```

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un fichier hors de cet arbre est refusé ; où ranger le sien : `archi.md` § Où je mets ce fichier | les routes seules dans `app/` : https://docs.expo.dev/router/basics/core-concepts/ | lint `boundaries/no-unknown-files` |
| Une feature n'importe pas une autre ; le partagé n'importe ni `features/` ni `app/` ; une route n'importe ni les `components/`, ni les `hooks/`, ni le `lib/` d'une feature | le sens unique : https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md | lint `import/no-restricted-paths` |
| `@/…` dès qu'on sort du dossier courant, jamais `../` | un fichier déplacé garde ses imports | lint `conventions-ts/imports` |
| Pas de barrel `index.ts` : on importe le fichier par son chemin | https://tkdodo.eu/blog/please-stop-using-barrel-files | relecture |
| Le proxy tRPC (`@/lib/trpc`, `@trpc/client`, `@trpc/tanstack-react-query`) s'importe dans un `*.queries.ts` ou `lib/` seulement, tests à part | l'écran ne touche jamais le client | lint `conventions-ts/acces` |

## Routes

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une route est un réexport nu de `features/<feature>/<Feature>Screen.tsx` : un écran par route, ni hook ni requête dans `app/` ; l'écran lit ses params | https://docs.expo.dev/router/basics/core-concepts/ | relecture |
| Un écran protégé passe par le `<Stack.Protected>` du layout racine, jamais par une redirection dans l'écran ; c'est un masquage client, le serveur garde ses contrôles | https://docs.expo.dev/router/advanced/protected/ | relecture |
| Un seul `_layout.tsx` racine pour iOS, Android et web, jamais de `_layout.web.tsx` | vécu en bba60d40 : un layout web à part, refusionné depuis | relecture |
| Un layout se décide sur la largeur mesurée, jamais sur `Platform.OS` ; les seuils dans un module de constantes, lus par un hook | un iPad en split-screen est étroit : https://reactnative.dev/docs/usewindowdimensions | relecture |
| Jamais `@react-navigation/*` ni `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK` : passer par `expo-router/*` | le bundler refuse ces imports (vu sur expo-router 56) : https://docs.expo.dev/router/migrate/sdk-55-to-56/ | relecture |
| Les suffixes `.ios`, `.android`, `.web`, `.native` pour une implémentation qui diffère vraiment ; une route garde sa version universelle ; un petit écart : `Platform.select` | https://docs.expo.dev/router/advanced/platform-specific-modules/ | relecture |
| Un deep-link est une fonction pure testée : payload `unknown` vers un `Href` ou `null`, repli en cascade, feature flags consultés | un payload de push est une entrée non maîtrisée (`socle.md` § Entrées et dates) : un lien mal formé n'ouvre jamais un écran cassé | relecture |

## Données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un `<entité>.queries.ts` par entité : ses `queryOptions` et `mutationOptions`, tirées du proxy (`trpc.posts.list.queryOptions(…)`) ; l'écran fait `useQuery(postsQueries.list())` ; un hook seulement s'il combine (deux requêtes, une requête et un état) | https://trpc.io/docs/client/tanstack-react-query/usage · https://tkdodo.eu/blog/creating-query-abstractions | relecture |
| Pas de fichier d'appels à côté (`<entité>.api.ts`) ; une API externe écrit ses `queryOptions` à la main dans le même fichier, autour d'un `fetch` (son `signal` : `references/react-details.md`) | le proxy tient lieu de SDK : https://trpc.io/docs/client/tanstack-react-query/setup | relecture |
| Les clés viennent de tRPC ; une mutation invalide la racine de sa feature (`trpc.posts.pathFilter()`), celle d'une autre feature par le même proxy, sans import entre features | une clé écrite à la main échappe à l'invalidation : https://trpc.io/docs/client/tanstack-react-query/usage | relecture |
| Un input inconnu au rendu : `enabled: !!id` et une garde, jamais `id!` ni `skipToken` | `refetch` ne relance pas une query sautée par `skipToken` (vu sur @tanstack/query-core 5) : https://tanstack.com/query/latest/docs/framework/react/guides/disabling-queries | relecture |
| `staleTime` écrit, au palier de la donnée : référence 30 min, liste métier 5 min, état volatile 30 à 60 s, lecture dont dépend une écriture `0` | à `0`, le défaut, chaque montage refetch : https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults | relecture |
| Un fichier s'envoie en `ArrayBuffer`, jamais en `Blob` ; une URL signée qui manque rend une icône de repli, sans lever ; clé de cache d'une image : la clé du fichier + `#<updated_at>` ; le flux d'envoi : `references/api-socle.md` § Fichiers | React Native envoie parfois un `Blob` vide ; vécu en f7267885 | relecture |

## Erreurs, réseau et session

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Pas de `try/catch` par écran : une erreur passe par le classifieur de `lib/`, source unique du `retry`, du toast et de Sentry (tableau ci-dessous) | un seul tri : https://tkdodo.eu/blog/react-query-error-handling | relecture |
| Une mutation toaste par `MutationCache.onError` ; un écran qui traite son erreur pose `meta: { errorHandledLocally: true }` | un canal unique, sans double toast (même source) | relecture |
| Un écran rend ses états par `QueryBoundary`, dans cet ordre : erreur sans données, en pause, chargement, contenu | une query en pause reste `isPending` : skeleton infini ; vécu en c7f533a2 | relecture |
| Un champ d'identité chargeable a un statut tri-état (`loading`, `ready`, `error`) | `null` seul est ambigu : spinner infini ; vécu en d62ee1c2 | relecture |
| La session se lit par `authClient.useSession()`, ni Context maison ni store ; une erreur réseau ne déconnecte pas | https://better-auth.com/docs/integrations/expo | relecture |

Ce que le classifieur lit d'une `TRPCClientError` (vu sur @trpc/client 11) :

| `error.data?.httpStatus` | Classe | Effet |
| --- | --- | --- |
| absent | réseau | une query relance et se replie hors ligne, sans toast ; une mutation toaste « hors ligne » ; ni l'une ni l'autre ne va à Sentry |
| 401 | session | déconnexion, sans toast |
| 412 | version | l'écran de mise à jour ; l'app native envoie `x-app-version` (`references/api-socle.md` § Le socle tRPC) |
| 400 | bug de contrat | Sentry ; le formulaire valide le même schéma avant l'envoi |
| autre 4xx | refus | toast du message de l'API ; ni Sentry ni `retry` |
| 500 et plus | bug | Sentry |

Le tri suit ce tableau, de haut en bas. Le toast d'un bug : une mutation toujours, générique ;
une query seulement si des données sont déjà en cache (`socle.md` § React).

## UI, tests et secrets

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Zéro valeur visuelle hors du thème : ni hex ni `fontSize` dans un écran ; `dark:` seulement si `colorScheme` est synchronisé | hors thème, une valeur ne suit ni le mode sombre ni la charte (`DESIGN.md` du projet) | relecture |
| Une confirmation passe par `ConfirmDialog`, une feuille par la primitive `Sheet` de `components/ui/` ; jamais `Alert.alert` ni `window.confirm`, `Modal` réservé à un popover natif | `Alert.alert` ne fait rien sur le web : https://github.com/necolas/react-native-web/blob/master/packages/react-native-web/src/exports/Alert/index.ts | relecture |
| Un test neuf se pose là où le `testMatch` de la config Jest le lit, et se voit rouge une fois | posé à côté, il passe le lint et ne tourne jamais : https://jestjs.io/docs/configuration#testmatch-arraystring | relecture |
| Un secret reste hors du dépôt et hors de `EXPO_PUBLIC_` | une variable `EXPO_PUBLIC_` part en clair dans le bundle : https://docs.expo.dev/guides/environment-variables/ | relecture |

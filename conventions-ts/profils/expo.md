# Le profil expo — une app Expo Router (iOS, Android, web)

Les règles de l'app, en plus de `socle.md`. Monter l'app ou régler son socle, ses formulaires et
son accessibilité : `references/expo-socle.md`.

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
| Un fichier hors de cet arbre est refusé ; où ranger le sien : `archi.md` § Où je mets ce fichier | les routes seules dans `app/` : https://docs.expo.dev/router/basics/core-concepts/ | lint `conventions-ts/arbre` |
| Une route n'importe ni les `components/`, ni les `hooks/`, ni le `lib/` d'une feature | le sens unique : https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md | lint `import/no-restricted-paths` |
| `@/…` dès qu'on sort du dossier courant, jamais `../` | un fichier déplacé garde ses imports | lint `conventions-ts/imports` |
| Pas de barrel `index.ts` : on importe le fichier par son chemin | https://tkdodo.eu/blog/please-stop-using-barrel-files | relecture |
| Le proxy tRPC (`@/lib/trpc`, `@trpc/client`, `@trpc/tanstack-react-query`) s'importe dans un `*.queries.ts` ou `lib/` seulement, tests à part | l'écran ne touche jamais le client | lint `conventions-ts/acces` |

## Routes

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une route est un réexport nu de `features/<feature>/<Feature>Screen.tsx` : ni hook ni requête dans `app/` | https://docs.expo.dev/router/basics/core-concepts/ | relecture |
| Un écran protégé : `<Stack.Protected>` du layout racine, jamais une redirection dans l'écran ; masquage client, le serveur garde ses contrôles | https://docs.expo.dev/router/advanced/protected/ | relecture |
| Une route et son `_layout.tsx` sont universels (iOS, Android, web) : jamais de `_layout.web.tsx` ni de route à suffixe `.web` | vécu en bba60d40 : un layout web à part, refusionné depuis | relecture |
| Un layout se décide sur la largeur mesurée, jamais sur `Platform.OS` | un iPad en split-screen est étroit : https://reactnative.dev/docs/usewindowdimensions | relecture |
| Jamais `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK` : passer par `expo-router/*` | le bundler refuse `@react-navigation/*` (vu sur expo-router 56) : https://docs.expo.dev/router/migrate/sdk-55-to-56/ | relecture |
| Une route s'ouvre par son URL seule : ses params se valident, un id invalide ou hors droits rend « introuvable », rien ne vient de l'écran d'avant | vécu en 95605158 (un lien direct ouvrait l'accueil) et 912924a6 (un id forgé finissait en erreur SQL) | relecture |
| Aucune écriture métier au montage d'un écran (lien direct, notification) : une mutation part d'un geste | vécu en 3b0ce731 : l'écran écrasait le serveur sans action de l'utilisateur | relecture |
| Un deep-link est une fonction pure testée : payload `unknown` vers un `Href` ou `null` | un payload de push est une entrée non maîtrisée (`socle.md` § Entrées et dates) : un lien mal formé n'ouvre jamais un écran cassé | relecture |

## Données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un `<entité>.queries.ts` par entité : ses `queryOptions` et `mutationOptions`, tirées du proxy ; un hook seulement s'il combine ; une API externe écrit ses `queryOptions` à la main dans le même fichier (son `signal` : `references/react-details.md`) | le proxy tient lieu de SDK : https://trpc.io/docs/client/tanstack-react-query/usage · https://tkdodo.eu/blog/creating-query-abstractions | relecture |
| Les clés viennent de tRPC ; une mutation invalide `trpc.<feature>.pathFilter()` en `onSettled`, celle d'une autre feature par le même proxy | une clé écrite à la main échappe à l'invalidation : https://trpc.io/docs/client/tanstack-react-query/usage ; en `onSuccess`, un refus laisse le cache périmé, vécu en 1536acdc | relecture |
| Un input inconnu au rendu : `enabled: !!id` et une garde, jamais `id!` ni `skipToken` | `refetch` ne relance pas une query sautée par `skipToken` (vu sur @tanstack/query-core 5) : https://tanstack.com/query/latest/docs/framework/react/guides/disabling-queries | relecture |
| `staleTime` écrit, au palier de la donnée : référence 30 min, liste métier 5 min, état volatile 30 à 60 s, lecture dont dépend une écriture `0` | à `0`, le défaut, chaque montage refetch : https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults | relecture |
| Un geste envoie une seule écriture : le bouton est occupé tant que la mutation tourne ; une mutation qui échoue garde la saisie et sa feuille ouverte | vécu en f227f7ea (un double-tap créait deux fois) et 1536acdc (la saisie perdue après un refus) | relecture |
| Rien qui décide : un droit se lit dans les `capabilities` de l'objet, jamais recalculé ; un objet créé hors ligne prend, jusqu'à sa synchro, celles que son parent donne à un objet créé ; un formulaire valide avec le schéma de l'input de l'API, importé de `packages/validators`, jamais recopié | une copie diverge du serveur (`profils/api.md` § Procédures) | relecture |
| Une liste longue est virtualisée (`FlatList`), sa `key` est l'id, jamais l'index ; ni tri, ni filtre, ni `new Date` dans `renderItem` | https://reactnative.dev/docs/scrollview · https://react.dev/learn/rendering-lists · https://reactnative.dev/docs/optimizing-flatlist-configuration | relecture |
| Un fichier s'envoie en `ArrayBuffer`, jamais en `Blob` ; le flux : `references/api-socle.md` § Fichiers | React Native envoie parfois un `Blob` vide ; vécu en f7267885 | relecture |

## Erreurs, réseau et session

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Pas de `try/catch` par écran : le classifieur de `lib/` (tableau ci-dessous) est la source unique du `retry`, du toast (`MutationCache.onError`) et de Sentry ; un écran qui traite son erreur pose `meta: { errorHandledLocally: true }` | un seul tri, sans double toast : https://tkdodo.eu/blog/react-query-error-handling | relecture |
| Un écran rend ses états par `QueryBoundary`, dans cet ordre : erreur sans données, en pause, chargement, contenu | une query en pause reste `isPending` : skeleton infini ; vécu en c7f533a2 | relecture |
| Un skeleton a la forme du contenu chargé, élément pour élément ; un composant changé qui a un skeleton le change avec lui | vécu en 0c936a05 : la page sautait à l'arrivée des données | relecture |
| Un champ d'identité chargeable a un statut tri-état (`loading`, `ready`, `error`) | `null` seul est ambigu : spinner infini ; vécu en d62ee1c2 | relecture |
| La session se lit par `authClient.useSession()`, ni Context maison ni store | https://better-auth.com/docs/integrations/expo | relecture |

Ce que le classifieur lit d'une `TRPCClientError` (vu sur @trpc/client 11) :

| `error.data?.httpStatus` | Classe | Effet |
| --- | --- | --- |
| absent | réseau | une query relance et se replie hors ligne, sans toast ; une mutation toaste « hors ligne » ; ni l'une ni l'autre ne va à Sentry |
| 401 | session | déconnexion, sans toast |
| 412 | version | l'écran de mise à jour ; l'app native envoie `x-app-version` (`references/api-socle.md` § Le socle tRPC) |
| 400 | bug de contrat | Sentry ; le formulaire valide le même schéma avant l'envoi |
| autre 4xx | refus | toast du message de l'API ; ni Sentry ni `retry` |
| 503 | surcharge | comme le réseau, sauf le toast d'une mutation : « serveur occupé » ; `retry` après `Retry-After` |
| autre 5xx | bug | Sentry |

Toast d'un bug : une mutation toujours, générique ; une query, voir `socle.md` § React.

## UI, tests et secrets

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une couleur vient du thème : ni palette de Tailwind, ni code de couleur, en dur ou en valeur arbitraire | hors thème, une valeur ne suit ni le mode sombre ni la charte (`DESIGN.md` du projet) | lint `conventions-ts/couleurs` |
| Ni `fontSize` ni nom de couleur (`white`, `bg-white`) en dur ; `dark:` seulement si `colorScheme` est synchronisé | ce que le lint ne voit pas de la ligne au-dessus | relecture |
| Une confirmation passe par `ConfirmDialog`, une feuille par la primitive `Sheet` de `components/ui/` ; jamais `Alert.alert` ni `window.confirm`, `Modal` réservé à un popover natif | `Alert.alert` ne fait rien sur le web : https://github.com/necolas/react-native-web/blob/master/packages/react-native-web/src/exports/Alert/index.ts | relecture |
| Une action icône seule porte son `accessibilityLabel`, une cible fait 44 px (ou `hitSlop`), un statut ne tient jamais à la couleur seule ; la suite : `references/expo-socle.md` § Accessibilité | vécu en 078b5cf5 (des cibles sous 44 px) ; WCAG 2.2, 4.1.2 et 1.4.1 : https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html | relecture |
| Un test neuf se pose là où le `testMatch` de Jest le lit | posé à côté, il passe le lint et ne tourne jamais : https://jestjs.io/docs/configuration#testmatch-arraystring | relecture |
| Un secret ne va jamais dans une variable `EXPO_PUBLIC_` | elle part en clair dans le bundle : https://docs.expo.dev/guides/environment-variables/ | relecture |

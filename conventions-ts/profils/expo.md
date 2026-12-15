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
| Un fichier hors de cet arbre est refusé ; où ranger le sien : `archi.md` § Où je mets ce fichier | les routes seules dans `app/` | lint `conventions-ts/arbre` |
| Une route n'importe ni les `components/`, ni les `hooks/`, ni le `lib/` d'une feature | une feature se retire sans toucher les autres | lint `import/no-restricted-paths` |
| `@/…` hors du dossier courant, jamais `../` | un fichier déplacé garde ses imports | lint `conventions-ts/imports` |
| Le proxy tRPC s'importe dans un `*.queries.ts` ou `lib/` seulement | l'écran ne touche jamais le client | lint `conventions-ts/acces` |

## Routes

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un layout se décide sur la largeur mesurée, jamais sur `Platform.OS` | un iPad en split-screen est étroit : https://reactnative.dev/docs/usewindowdimensions | relecture |
| L'`ErrorBoundary` d'un `_layout.tsx` n'est qu'un filet, à la racine, jamais à la place de celle de chaque écran | vécu : celle de la racine effaçait sidebar et onglets ; celle d'un écran attrape avant (vu sur expo-router 58) | relecture |
| Une route s'ouvre par son URL seule : ses params se valident, un id invalide ou hors droits rend « introuvable », rien ne vient de l'écran d'avant | vécu en 95605158 (un lien direct ouvrait l'accueil) et 912924a6 (un id forgé finissait en erreur SQL) | relecture |
| Aucune écriture métier au montage d'un écran (lien direct, notification) : une mutation part d'un geste | vécu en 3b0ce731 : l'écran écrasait le serveur sans action de l'utilisateur | relecture |
| Un deep-link est une fonction pure testée : payload `unknown` vers un `Href` ou `null` | un payload de push est une entrée non maîtrisée (`socle.md` § Entrées et dates) : un lien mal formé n'ouvre jamais un écran cassé | relecture |

## Données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un `<entité>.queries.ts` par entité : ses `queryOptions` et `mutationOptions`, tirées du proxy ; un hook seulement s'il combine ; une API externe écrit ses `queryOptions` à la main dans le même fichier (son `signal` : `references/react-details.md`) | le proxy tient lieu de SDK | relecture |
| Une mutation invalide en `onSettled` de `useMutation`, même par une fonction, jamais en `onSuccess` ni dans `mutate()` | un refus laisse le cache périmé, `mutate()` se perd au démontage ; vécu en 1536acdc | lint `conventions-ts/requetes` ; une fonction passée en onSuccess, l'appel dans mutate : relecture |
| Un pull-to-refresh tourne sur son geste, jamais sur `isRefetching` ni `isFetching` | un fetch de fond fait tourner le spinner | lint `conventions-ts/requetes` |
| Un input inconnu au rendu : `enabled: !!id` et une garde, jamais `skipToken` | `refetch` ne relance pas une query sautée par `skipToken` | relecture |
| Le `staleTime` suit le palier de la donnée : référence 30 min, liste métier 5 min, état volatile 30 à 60 s, lecture dont dépend une écriture `0` | à `0`, le défaut, chaque montage refetch | relecture |
| Un geste envoie une seule écriture : le bouton est occupé tant que la mutation tourne ; une mutation qui échoue garde la saisie et sa feuille ouverte | vécu en f227f7ea (un double-tap créait deux fois) et 1536acdc (la saisie perdue après un refus) | relecture |
| Rien qui décide : un droit se lit dans les `capabilities` de l'objet, jamais recalculé ; un objet créé hors ligne prend, jusqu'à sa synchro, celles que son parent donne à un objet créé ; un formulaire valide avec le schéma de l'input de l'API, importé du paquet de schémas partagé, jamais recopié | une copie diverge du serveur (`profils/api.md` § Procédures) | relecture |
| Un fichier s'envoie en `ArrayBuffer`, jamais en `Blob` ; le flux : `references/api-socle.md` § Fichiers | React Native envoie parfois un `Blob` vide ; vécu en f7267885 | relecture |
| Une liste longue est virtualisée (`FlatList`), sa `key` est l'id, jamais l'index ; ni tri, ni filtre, ni `new Date` dans `renderItem` | https://reactnative.dev/docs/optimizing-flatlist-configuration | relecture |

## Erreurs, réseau et session

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Le classifieur de `lib/` (`references/expo-socle.md`) est la source unique du `retry`, du toast (`MutationCache.onError`) et de Sentry | un seul tri, sans double toast : https://tkdodo.eu/blog/react-query-error-handling | relecture |
| Un skeleton a la forme du contenu chargé, élément pour élément ; un composant changé qui a un skeleton le change avec lui | vécu en 0c936a05 : la page sautait à l'arrivée des données | relecture |
| Un champ d'identité chargeable a un statut tri-état (`loading`, `ready`, `error`) | `null` seul est ambigu : spinner infini ; vécu en d62ee1c2 | relecture |

## UI, tests et secrets

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une couleur vient du thème : ni palette de Tailwind, ni code de couleur | hors thème, une valeur ne suit ni le mode sombre ni la charte (`DESIGN.md` du projet) | lint `conventions-ts/couleurs` |
| Ni `white`, ni `black`, ni opacité sur un token hors de `components/ui/` | un ton fait main diverge du thème | lint `conventions-ts/tokens` |
| Hors de `components/ui/`, on compose les primitives sans les restyler (place seule) ni `@rn-primitives` hors `PortalHost` ; une feature ne coupe ni ces verrous ni le `react/forbid-elements` du projet | une primitive se règle une fois, dans `components/ui/` | lint `conventions-ts/primitives`, `conventions-ts/restyle`, `conventions-ts/headless` |
| Un champ passe par la primitive de formulaire : `Controller` et `useController` ne s'importent que dans `components/ui/` | libellé, `ref` et erreur tenus une fois ; vécu : 36 `Controller` sur 37 sans `ref` | lint `conventions-ts/formulaires` |
| Une date s'affiche et se calcule par le module de dates du projet, qui tient le fuseau du métier | le fuseau de l'appareil décale le jour ; vécu : 24 formateurs dispersés | lint `conventions-ts/dates` |
| Une API dépréciée ne s'écrit pas : la remplaçante que nomme son `@deprecated` | vécu : 23 usages à un audit | lint `@typescript-eslint/no-deprecated` |
| Une primitive qui manque à `components/ui/` se tire par `npx @react-native-reusables/cli add` | une copie maison diverge : https://reactnativereusables.com/docs/cli | relecture |
| Une cible fait 44 px (ou `hitSlop`), un statut ne tient jamais à la couleur seule ; la suite : `references/expo-socle.md` § Accessibilité | vécu en 078b5cf5 (des cibles sous 44 px) ; WCAG 2.2, 1.4.1 | relecture |
| Un test neuf se pose là où le `testMatch` de Jest le lit | posé à côté, il passe le lint et ne tourne jamais : https://jestjs.io/docs/configuration#testmatch-arraystring | relecture |
| Un secret ne va jamais dans une variable `EXPO_PUBLIC_` | elle part en clair dans le bundle : https://docs.expo.dev/guides/environment-variables/ | relecture |

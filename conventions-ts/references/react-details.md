# React et TanStack Query — les cas rares

Les règles du quotidien sont dans `socle.md`. Ici, ce qui ne sert qu'au cas nommé : à lire avant d'y
toucher.

## Écran ou onglet masqué dont l'état doit survivre

- Scroll, saisie : `<Activity mode="hidden">`. ⚠️ Ses Effects sont nettoyés, puis recréés au retour ;
  sur le web, son DOM reste, donc un `<video>` masqué joue encore sans cleanup. Next avec
  `cacheComponents` le fait déjà par route (vu sur next 16).

## React Compiler

- ⚠️ Le Compiler saute, sans avertissement, une fonction dont un `try` a un `finally`, un `throw`,
  ou une expression conditionnelle ou logique (`? :`, `&&`, `||`, `??`, `?.`) ; le reste d'un
  `try/catch` compile (règle `todo` coupée, vu sur babel-plugin-react-compiler 1).
- Sortie de secours : `'use no memo'` en tête de fonction, avec un commentaire qui dit pourquoi.

## TanStack Query

- Une abstraction ne prend pas de paramètre `options` : étaler au point d'appel,
  `useQuery({ ...xOptions(), select })`.
- **Prefetch** : `queryClient.query(xOptions()).catch(noop)` (5.102.0) ; `prefetchQuery` et
  `fetchQuery` sont dépréciées, `ensureQueryData` devient `query({ ...options, staleTime:
  'static' })` (vu sur @tanstack/react-query 5, retrait à la v6).
- ⚠️ `staleTime: 'static'` est insensible à `invalidateQueries` : `Infinity` si l'invalidation
  manuelle doit marcher.
- Passer le `signal` de la `queryFn` à `fetch` : sans lui, `cancelQueries` annule côté cache mais
  la requête réseau continue.
- `enabled` ne dépend que de ce que lit la `queryFn` (id, org) : une condition de plus (un profil
  chargé) retient toutes les queries, et pour de bon si elle échoue (vécu en 419aedf5). Liste vers
  détail sans flash : `placeholderData` tiré du cache de la liste
  (https://tanstack.com/query/latest/docs/framework/react/guides/placeholder-query-data).
- Une clé qui varie (filtre, page, mois) : `placeholderData: keepPreviousData`, pas un skeleton à
  chaque changement (vécu en a7d92fa7) ; sauf des chiffres agrégés, qui se liraient comme ceux du
  nouveau filtre : `isPlaceholderData` les marque, ou ils attendent.
- **Polling** : palier volatile seulement (le profil de la plateforme), jamais sous 60 s ;
  `refetchInterval` ignore `staleTime` ; l'arrêter en retournant `false`, pas par
  `enabled: false`, qui coupe aussi l'invalidation et le refetch.

## États d'un écran

- Une query d'appoint (géolocalisation, météo) n'entre ni dans le chargement ni dans l'erreur de la
  zone principale : elle a son skeleton ou son erreur à elle (vécu en 0b51ccef : une géolocalisation
  lente tenait la zone en skeleton).
- Un refetch de fond raté garde le contenu en cache : l'erreur plein écran teste
  `data === undefined`, pas `isError` (vécu en 77e8d4c9).
- Un statut qui dépend de l'heure (en cours, à venir) se recalcule avec le temps, par un minuteur,
  jamais figé au fetch (vécu en c1349569).

## Zustand

- Ni donnée serveur (TanStack Query la tient), ni `useX()` sans sélecteur : un sélecteur par champ,
  `useX((s) => s.champ)`, ou `useShallow` ; sans lui, chaque changement du store rend le composant
  (https://github.com/pmndrs/zustand/blob/main/README.md).

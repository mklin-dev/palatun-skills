# App Expo — le socle

> Lu à la création d'une app Expo et avant de toucher à son socle (`lib/trpc.ts`, le client de
> query, le shell et la navigation, l'auth, le push, le build), et relu avec un formulaire ou
> l'accessibilité d'un écran, sur renvoi de `profils/expo.md`, qui porte les règles de tous les
> jours. Le backend : notre API (`profils/api.md`).

## Le client de l'API

- `lib/trpc.ts` : `createTRPCOptionsProxy<AppRouter>`, `httpBatchLink`, superjson : l'intégration que tRPC
  recommande (`@trpc/tanstack-react-query`), le proxy rend les `queryOptions`, les clés et les
  types.
  - Natif : `async headers()` qui **attend** `authClient.getCookie()` (asynchrone), avec
    `credentials: 'omit'` (doc Better Auth).
  - Web (la même app) : `headers` sans `getCookie()`, qui y rejette (expo-secure-store n'existe
    pas sur web) ; le navigateur porte le cookie : `credentials: 'include'` par le `fetch` du
    lien (vu sur @better-auth/expo 1.7).
  - `maxURLLength` explicite (2083, l'exemple de la doc) et `maxItems` ≤ le `maxBatchSize` du
    serveur : infinis par défaut, un gros lot rendrait un 400 (vu sur @trpc/client 11).
  - Pas `httpBatchStreamLink` : aucune procédure ne stream, et React Native lui demande des
    polyfills.
  - Natif : l'en-tête `x-app-version` (`nativeApplicationVersion` d'`expo-application`) part
    avec chaque appel : sans lui, la version minimale ne se déclenche jamais
    (`references/api-socle.md` § Le socle tRPC).
- Avec des organisations : l'en-tête `x-organization-id` part avec chaque appel
  (`references/api-socle.md` § Organisations). Les clés tRPC n'ont ni org ni user : au changement
  d'org comme à la déconnexion (§ Auth et session), `queryClient.clear()`.

```ts
// features/posts/posts.queries.ts — le gabarit d'une entité
export const postsQueries = {
  list: () => trpc.posts.list.queryOptions(undefined, { staleTime: 5 * 60_000 }),
  byId: (id: string | undefined) =>
    trpc.posts.byId.queryOptions({ id: id ?? '' }, { enabled: !!id, staleTime: 5 * 60_000 }),
}
export const createPostMutation = () => trpc.posts.create.mutationOptions({
  onSettled: () => queryClient.invalidateQueries(trpc.posts.pathFilter()),
})
```

## Le client de query et le classifieur

- **Le classifieur d'erreurs : un module de `lib/` sans import**, chargé avant Sentry ; sa
  place : `profils/expo.md` § Erreurs, réseau et session.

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

- `networkMode: 'offlineFirst'` sur les queries (le repli hors ligne vit dans la `queryFn`),
  `'online'` sur les mutations (pause et rejeu à la reconnexion) ; `retry` en fonction, qui coupe
  sur une erreur déterministe.
- `onlineManager` sur NetInfo **en natif seulement** (sur le web, il écraserait les événements du
  navigateur), lu sur `isInternetReachable`, pas la seule présence d'un lien : un réseau accroché
  sans données faisait échouer les écritures au lieu de les mettre en pause (vécu en e45c634f) ;
  `focusManager` sur `AppState`, branchés une fois
  (https://tanstack.com/query/latest/docs/framework/react/react-native).
- Chaque requête a un délai borné (vécu en 09a61bd5 : une requête ne rendait jamais la main).
- Une mutation en pause (hors ligne) : son bouton le dit, sans tourner sans fin (vécu en
  d609cad7) ; ce qui suit un `await mutateAsync` (navigation, remise à zéro) vérifie que l'écran
  est encore là : elle aboutit parfois après le départ de l'utilisateur (vécu en 8ca9839a).
- Persistance, seulement si l'app doit s'ouvrir hors ligne sur ses dernières données :
  `PersistQueryClientProvider`, `gcTime` ≥ `maxAge`, un `buster` par version
  (https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient) ; pas de
  persister par query. Il se purge avec le cache (§ Auth et session).
- Une mutation en pause meurt avec l'app : persistée (`setMutationDefaults` et le persister,
  rejouée au lancement) ou sa perte écrite comme assumée (vécu en 27b96810).

## Routes et shell

- Auth = `<Stack.Protected guard={…}>` empilés dans le layout racine, jamais une redirection par
  écran ; c'est un masquage client, le serveur garde ses contrôles
  (https://docs.expo.dev/router/advanced/protected/).
- `unstable_settings = { anchor: '(tabs)' }` sur le Stack racine : sans lui, un deep-link vers un
  écran secondaire n'a rien dessous et le retour sort de l'app
  (https://docs.expo.dev/router/advanced/router-settings/).
- **La nav est de la donnée** : `components/navigation/nav-config.ts`, sans JSX, sans hook, sans
  `Platform.OS`, sans breakpoint en dur ; le layout des tabs se génère en la mappant ; `href`
  typé (`Href`).
- Une route et son `_layout.tsx` sont universels (iOS, Android, web) : jamais de `_layout.web.tsx`
  ni de route à suffixe `.web` (vécu en bba60d40 : un layout web à part, refusionné depuis).
- Jamais `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK` : passer par `expo-router/*`, le bundler refuse
  `@react-navigation/*` (vu sur expo-router 56 : https://docs.expo.dev/router/migrate/sdk-55-to-56/).
- Un lien profond vers une donnée d'org (notification, push) porte l'org : un membre de deux orgs
  ouvrait sinon celle de l'autre (vécu en 880567bc).
- Une permission refusée laisse un chemin dégradé, jamais une impasse
  (https://developer.android.com/training/permissions/requesting).
- Tabs natives par défaut, tab bar JS seulement si le shell est adaptatif.
- Push : module en import dynamique dans un effet, derrière une gate (web, Expo Go). Le tap qui a
  ouvert l'app n'arrive pas au listener → `getLastNotificationResponse()` en plus (vu sur
  expo-notifications 58).

## Auth et session

- La session se lit par `authClient.useSession()`, ni Context maison ni store
  (https://better-auth.com/docs/integrations/expo).
- **À la déconnexion** : `authClient.signOut()` d'abord (sinon un écran monté relance sa query),
  puis `queryClient.clear()`, la purge du persister et celle des clés de storage du namespace de
  l'app, sinon une query key sans userId fuit au compte suivant (vécu en 8892b9e9) ; le jeton push
  se détache aussi, même hors ligne (vécu en 1a8bf896 : l'appareil recevait encore les push du
  compte sorti).
- ⚠️ `queryClient.clear()` retire aussi les mutations en pause, qui ne partent plus jamais (vu
  sur @tanstack/query-core 5) : avec des gestes en attente hors ligne, la déconnexion et le
  changement d'org le disent d'abord à l'utilisateur.
- Une file d'écritures que le projet tient en storage, hors du persister : chaque entrée porte le
  `userId` et l'`orgId` de son geste, et ne part que sous la même session et la même org ; sinon
  elle attend, et l'utilisateur décide de la vider. Elle part avec l'en-tête du moment : sans ce
  lien, les écritures d'un compte ou d'une org s'écrivent chez l'autre.
- Storage de session : SecureStore, par le plugin Expo de Better Auth ; pas de chiffrement maison
  par-dessus.

## Formulaires

- Un écran de formulaire : `KeyboardAwareScrollView` de react-native-keyboard-controller, qui suit
  le champ actif
  (https://kirillzyusko.github.io/react-native-keyboard-controller/docs/api/components/keyboard-aware-scroll-view) ;
  un champ dans une feuille : le champ de la feuille (`BottomSheetTextInput`), sinon le clavier la
  recouvre (https://gorhom.dev/react-native-bottom-sheet/keyboard-handling).
- `Controller` passe `ref={field.ref}` au champ : le focus va à la première erreur
  (https://react-hook-form.com/docs/usecontroller/controller).

## Accessibilité

La suite de la ligne de `profils/expo.md` § UI, tests et secrets.

- Un état (coché, ouvert, occupé) se pose en `aria-checked`, `aria-expanded`, `aria-busy` sur un
  `Pressable` ou une `View` : `accessibilityState` n'atteint pas le web (vu sur react-native-web
  0.21 ; vécu en e9a0a0ac) ; l'élément actif d'une navigation en `tab` et `aria-selected` dans un
  `tablist`, jamais `selected` sur un `button`, muet sur le web.
- Pas de hauteur fixe sur un conteneur de texte : le texte agrandi s'y coupe
  (https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html).
- Tout glisser a son équivalent au tap
  (https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
- Un statut important (hors ligne, enregistré, échec) s'annonce au lecteur d'écran
  (`accessibilityLiveRegion`, `AccessibilityInfo.announceForAccessibility` ; vécu en d581e377).
- Une animation en boucle, `Animated` ou `LayoutAnimation` suit `useReducedMotion` (vécu en
  0bb85127).
- Une feuille se ferme sans geste et par le retour Android (vécu en 0406ad04 : le retour dépilait
  l'écran sous la feuille ouverte).

## Build, EAS et Sentry

- `runtimeVersion` en policy `appVersion` si l'app a expo-updates (OTA) : c'est la configuration
  recommandée, `fingerprint` est expérimental (https://docs.expo.dev/eas-update/deployment/,
  vérifié le 2026-11-26) ; le numéro de build vit chez EAS. Env validé
  par Zod en CI.
- Sentry, plateforme seulement : init native, wrapper metro d'Expo (sans lui, pas de Debug ID),
  plugin dans la config, intégration Expo Router ; le reste → `references/sentry.md`.
- E2E, optionnel : 3 ou 4 parcours critiques, par Maestro
  (https://docs.expo.dev/eas/workflows/examples/e2e-tests/).

## Non-défauts assumés

| On ne fait pas | Pourquoi |
| --- | --- |
| Local-first (LiveStore, Legend State…) | outillage pas mûr, selon Expo : https://docs.expo.dev/guides/local-first/ |
| MMKV | prebuild + dépendance native ; AsyncStorage suffit |
| Detox | Expo n'en documente plus le montage |
| Optimistic par défaut | rollback complexe pour un gain rare |

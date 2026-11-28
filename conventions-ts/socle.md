---
paths:
  - "**/*.{ts,tsx}"
  - "**/package.json"
  - "**/tsconfig*.json"
---

# Le socle — tout projet TypeScript

Les règles de tout projet TS, React compris ; le fichier du type ajoute les siennes (§ Avant un
geste). Une ligne : la règle, son pourquoi et sa preuve, son verrou (`SKILL.md` § Le registre).
L'`AGENTS.md` du projet prime quand l'écart y est écrit avec sa raison.

## Nommage

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Fichiers et dossiers en `kebab-case` (`drone-card.tsx`) | l'usage majoritaire : https://expo.dev/blog/expo-app-folder-structure-best-practices · https://ui.shadcn.com/docs/components-json | lint `check-file/filename-naming-convention`, `check-file/folder-naming-convention` |
| Le point d'entrée d'une feature, `<Feature>Screen.tsx` (expo) ou `<Feature>Template.tsx` (next), en PascalCase | le seul fichier qu'une route prend de la feature (`archi.md` § Où je mets ce fichier) | lint `check-file/filename-naming-convention` (`conventions-ts/noms-point-d-entree`, pour un nom en Screen ou Template) |

## TypeScript

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `any` interdit ; en typage avancé (générique contraint), un `eslint-disable-next-line` ciblé et commenté | il éteint le typage de tout ce qu'il touche | lint `@typescript-eslint/no-explicit-any` |
| `as` interdit, sauf `as const` et une conversion qu'une lib impose ; affiner par un type guard `is` | un cast fait taire l'erreur de type qu'il fallait corriger : https://typescript-eslint.io/rules/consistent-type-assertions/ | relecture |
| Aucune promesse orpheline, aucune passée là où on attend `void` | une promesse rejetée sans `catch` disparaît sans trace | lint `@typescript-eslint/no-floating-promises`, `@typescript-eslint/no-misused-promises` |
| Un handler JSX (`onPress`, `onSubmit`) appelle une fonction qui gère l'erreur, jamais une `async` nue | le lint laisse passer les attributs JSX (pour `onSubmit={handleSubmit(…)}`) ; vécu en 4081d8a4 : un `onPress` async sans `catch` | relecture |
| `import type` pour un type | `verbatimModuleSyntax` l'exige (`setup.md` § TypeScript — config) | lint `@typescript-eslint/consistent-type-imports` |
| Aucune variable inutilisée | une variable jamais lue est du code mort, ou une valeur calculée puis oubliée | lint `@typescript-eslint/no-unused-vars` |
| `react-hooks/exhaustive-deps` jamais coupé : ajouter la dépendance, `useEffectEvent` pour une valeur lue sans relancer l'effet (jamais pour une valeur qui doit le relancer), ou restructurer ; en dernier recours, un `eslint-disable-next-line` ciblé, sa raison après `--` (une paire `eslint-disable` / `eslint-enable` serrée sur le tableau de dépendances, s'il porte une alerte par ligne) | un disable fait sauter en silence la compilation de tout le composant par le Compiler (vu sur eslint-plugin-react-hooks 7 : `DEFAULT_ESLINT_SUPPRESSIONS`) | relecture |

## Entrées et dates

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une variable d'environnement requise et absente arrête l'app au démarrage : un schéma Zod `.parse()` dans `env.ts`, importé en premier | vécu en 00c86ec4 : un DSN Sentry absent au build laissait le SDK muet | relecture |
| `.env` jamais commité ; `.env.schema` versionné si besoin | un secret commité reste dans l'historique | relecture |
| Une entrée non maîtrisée (body HTTP, réponse d'API, params d'URL, storage) : `unknown` puis `safeParse` ; `parse` réservé au boot | vécu en c3474ce0 : un body mal formé répondait 500 au lieu de 400 | relecture |
| Erreurs Zod : `z.treeifyError(err)` / `z.flattenError(err)`, jamais `err.flatten()` ni `err.format()` | dépréciées (vu sur zod 4) : https://zod.dev/v4/changelog | relecture |
| Un instant en `timestamptz` / ISO UTC ; une date sans heure (naissance, échéance) en `date`, manipulée en string `YYYY-MM-DD`, jamais par `new Date("2026-09-02")` | le parse en UTC décale d'un jour selon le fuseau ; vécu en 6fd35f64 : un jour lu comme un instant, « aujourd'hui » refusé avant midi | relecture |

## React (expo, next)

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `useEffect` pour se synchroniser avec un système externe (DOM, abonnement, timer, lib tierce) ; les données passent par le Server Component (web) ou TanStack Query (mobile), pas par un fetch dans un effet | un fetch en effet gère ses courses à la main ; React renvoie au mécanisme du framework ou à un cache : https://react.dev/learn/you-might-not-need-an-effect#fetching-data | relecture |
| Pas de `useMemo`, `useCallback` ni `React.memo` par défaut ; sauf une référence stable qu'exige une lib non React ou une dépendance d'effet ; une mémo existante reste | le Compiler mémoïse, partout ; enlever une mémo change la sortie compilée : https://react.dev/learn/react-compiler/introduction | relecture |
| Un écran ou un onglet masqué dont l'état doit survivre (scroll, saisie) : `<Activity>` | https://react.dev/reference/react/Activity ; ses pièges : `references/react-details.md` | relecture |
| Formulaires : React Hook Form + `zodResolver`, web et mobile, schéma partagé | `<form action>` et `useActionState` n'existent pas en React Native : un seul défaut | relecture |
| TanStack Query sur le web Next : pas par défaut (rafraîchir un bloc, liste infinie, cache partagé) ; jamais une Server Action dans une `queryFn` | les Server Actions partent en série : https://nextjs.org/docs/app/guides/server-actions#sequential-dispatch-on-the-client | relecture |
| Hors tRPC (qui les fournit), une factory `queryOptions()` par feature ; jamais une clé en dur ailleurs | vécu en 7b7aaf25 : des clés en dur, pas invalidées, une liste restée périmée | relecture |
| Les erreurs de query : `QueryCache.onError` global, Sentry dédupliqué par query ; un toast seulement si des données sont déjà en cache | un refetch de fond raté ne vide pas l'écran : https://tkdodo.eu/blog/react-query-error-handling | relecture |

## Tests et dépendances

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Pas de dossier `tests/` à la racine de `src/` : les tests co-localisés dans la feature (`__tests__/` ou `<fichier>.test.ts(x)`) | le test vit et part avec son code | lint `boundaries/no-unknown-files` |
| Vitest côté web, jest-expo côté mobile | le défaut de chaque doc : https://docs.expo.dev/develop/unit-testing/ · https://nextjs.org/docs/app/guides/testing | relecture |
| `typescript` épinglé en `~6.0.3` : une montée le garde | `latest` est TS 7, que le peer de typescript-eslint refuse (vu sur typescript-eslint 8) : https://typescript-eslint.io/users/dependency-versions/ | relecture |

## Avant un geste

Dans le dossier de ce fichier :

- L'organisation d'une app : `archi.md` ; sa plateforme : `profils/next.md`, `profils/expo.md` ; une API
  maison : `profils/api.md` ; à lire avant d'agir.
- Les cas rares de React et TanStack (prefetch, `signal`, polling, `staleTime: 'static'`,
  paramètre `options`, ce que le Compiler saute, `'use no memo'`) : `references/react-details.md`.
- Un formulaire web (validation serveur, autorisation, canal de soumission) : `profils/next.md`
  § Actions.
- Sentry (`init`, `setUser`, envoi d'erreurs) : `references/sentry.md`.
- Un dépôt déployé en production (pnpm, Dependabot) : `references/pnpm-securite.md` ; sa CI :
  `ci-setup`.

## Definition of Done

**Source unique** : les skills et les checklists des projets la citent sans la recopier.

1. `tsc --noEmit` passe (sortie visible).
2. `lint` passe **sans warning** (`--max-warnings 0`, sortie visible) : `exhaustive-deps`,
   `incompatible-library` et `unsupported-syntax` sont en `warn` (vu sur eslint-plugin-react-hooks
   7.1.1, son tarball).
3. `test` passe (sortie visible) ; sans test sur le chemin touché, le dire.
4. `build` passe (sortie visible).
5. Diff relu.

Les commandes de 1 à 4 : l'`AGENTS.md` du projet, § Commandes (sinon ses vérifications).

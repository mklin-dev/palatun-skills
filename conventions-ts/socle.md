---
paths:
  - "**/*.{ts,tsx}"
  - "**/package.json"
  - "**/tsconfig*.json"
---

# Le socle — tout projet TypeScript

Les règles de tout projet TS ; le fichier du type ajoute les siennes (§ Avant un geste). Une
ligne : règle, pourquoi, verrou (`SKILL.md` § Le registre).

## Organisation

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Le moins de pièces : le natif du framework, puis le registre (shadcn, react-native-reusables), le partagé du projet, une lib standard et répandue ; le code neuf en dernier ; une dépendance de niche écrit sa raison | une pièce de plus, code ou dépendance, se maintient : https://boringtechnology.club/ · https://research.swtch.com/deps | relecture |
| La base tient l'intégrité : FK, `UNIQUE`, `CHECK`, transition d'état atomique ; un trigger métier, l'exception, sa raison écrite | https://martinfowler.com/articles/dblogic.html | relecture |
| Features isolées, le partagé à sens unique | `archi.md` § Règle d'import et verrou | lint `conventions-ts/verrous` |
| Fichiers et dossiers en `kebab-case` (`drone-card.tsx`) | l'usage majoritaire : https://expo.dev/blog/expo-app-folder-structure-best-practices · https://ui.shadcn.com/docs/components-json | lint `check-file/filename-naming-convention`, `check-file/folder-naming-convention` |
| Le point d'entrée d'une feature, `<Feature>Screen.tsx` (expo) ou `<Feature>Template.tsx` (next), en PascalCase | le seul fichier qu'une route prend de la feature (`archi.md` § Où je mets ce fichier) | lint `check-file/filename-naming-convention` (`conventions-ts/noms-point-d-entree`) |

## TypeScript

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `any` interdit | il éteint le typage de tout ce qu'il touche | lint `@typescript-eslint/no-explicit-any` |
| `as` interdit, sauf `as const` et une conversion qu'une lib impose ; affiner par un type guard `is` | un cast fait taire l'erreur de type qu'il fallait corriger : https://typescript-eslint.io/rules/consistent-type-assertions/ | relecture |
| Aucune promesse orpheline, aucune passée là où on attend `void` | une promesse rejetée sans `catch` disparaît sans trace | lint `@typescript-eslint/no-floating-promises`, `@typescript-eslint/no-misused-promises` |
| Un handler JSX (`onPress`, `onSubmit`) appelle une fonction qui gère l'erreur, jamais une `async` nue | le lint laisse passer les attributs JSX (pour `onSubmit={handleSubmit(…)}`) ; vécu en 4081d8a4 | relecture |
| `import type` pour un type | `verbatimModuleSyntax` (`setup.md`) | lint `@typescript-eslint/consistent-type-imports` |
| Un `eslint-disable` nomme sa règle et porte sa raison | une directive muette cache la règle qu'elle coupe | lint `conventions-ts/directives` |
| `exhaustive-deps` jamais coupé : ajouter la dépendance, `useEffectEvent` pour une valeur lue sans relancer l'effet, sinon restructurer ; en dernier recours un `eslint-disable-next-line`, sa raison après `--` | un disable fait sauter la compilation du composant par le Compiler (vu sur eslint-plugin-react-hooks 7) | relecture |

## Entrées et dates

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une variable d'environnement requise et absente arrête l'app au démarrage : un schéma Zod `.parse()` dans `env.ts`, importé en premier | vécu en 00c86ec4 : un DSN Sentry absent au build laissait le SDK muet | relecture |
| `.env` jamais commité | un secret commité reste dans l'historique | relecture |
| Une entrée non maîtrisée (body HTTP, réponse d'API, params d'URL, storage) : `unknown` puis `safeParse` ; `parse` réservé au boot | vécu en c3474ce0 : un body mal formé répondait 500 au lieu de 400 | relecture |
| Erreurs Zod : `z.treeifyError(err)` / `z.flattenError(err)`, jamais `err.flatten()` ni `err.format()` | dépréciées (vu sur zod 4) : https://zod.dev/v4/changelog | relecture |
| Un instant en `timestamptz` / ISO UTC ; une date sans heure en `date`, string `YYYY-MM-DD`, jamais `new Date("2026-09-02")` | le parse en UTC décale d'un jour ; vécu en 6fd35f64 | relecture |

## React (expo, next)

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un composant qui manque : celui du registre ; sinon composé de primitives ; sinon une primitive neuve dans `components/ui/`, sur la lib headless du registre, au catalogue du `DESIGN.md`, jamais dans une feature | une copie maison diverge ; vécu : 6 dialogs refaits à un audit | relecture |
| Les données passent par le Server Component (web) ou TanStack Query (mobile), jamais par un fetch dans un `useEffect` | un fetch en effet gère ses courses à la main : https://react.dev/learn/you-might-not-need-an-effect#fetching-data | relecture |
| Pas de `useMemo`, `useCallback` ni `React.memo` : le Compiler mémoïse (`reactCompiler: true`, que `create-next-app` laisse coupé, vu sur next 16.5) ; une référence stable qu'exige une lib non React ou une dépendance d'effet reste permise, une mémo existante aussi | enlever une mémo change la sortie compilée : https://react.dev/learn/react-compiler/introduction | relecture |
| Un écran ou un onglet masqué dont l'état doit survivre (scroll, saisie) : `<Activity>` | https://react.dev/reference/react/Activity ; ses pièges : `references/react-details.md` | relecture |
| Formulaires : React Hook Form + `zodResolver`, web et mobile, schéma partagé | `<form action>` et `useActionState` n'existent pas en React Native : un seul défaut | relecture |
| TanStack Query sur le web Next seulement pour rafraîchir un bloc, une liste infinie ou un cache partagé ; jamais une Server Action dans une `queryFn` | les Server Actions partent en série : https://nextjs.org/docs/app/guides/server-actions#sequential-dispatch-on-the-client | relecture |
| Hors tRPC (qui les fournit), une factory `queryOptions()` par feature ; jamais une clé en dur ailleurs | vécu en 7b7aaf25 : des clés en dur, pas invalidées, une liste restée périmée | relecture |
| Les erreurs de query : `QueryCache.onError` global, Sentry dédupliqué par query ; un toast seulement si des données sont déjà en cache | un refetch de fond raté ne vide pas l'écran : https://tkdodo.eu/blog/react-query-error-handling | relecture |

## Tests et dépendances

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Pas de dossier `tests/` à la racine de `src/` : les tests co-localisés dans la feature (`__tests__/` ou `<fichier>.test.ts(x)`) | le test vit et part avec son code | lint `conventions-ts/arbre` |
| Vitest côté web, jest-expo côté mobile | le défaut de chaque doc : https://docs.expo.dev/develop/unit-testing/ · https://nextjs.org/docs/app/guides/testing | relecture |
| `typescript` épinglé en `~6.0.3` : une montée le garde | `latest` est TS 7, que le peer de typescript-eslint refuse (vu sur typescript-eslint 8) : https://typescript-eslint.io/users/dependency-versions/ | relecture |

## Avant un geste

Dans le dossier de ce fichier :

- L'organisation d'une app : `archi.md` ; sa plateforme : `profils/next.md` (formulaire web :
  § Actions, puis `references/next-socle.md` § Les gabarits), `profils/expo.md` ; une API maison :
  `profils/api.md`.
- Cas rares de React et TanStack (prefetch, `signal`, polling, états d'un écran, Zustand…) :
  `references/react-details.md`.
- Sentry (`init`, `setUser`, envoi d'erreurs) : `references/sentry.md`.
- Un dépôt déployé en production (pnpm, Dependabot) : `references/pnpm-securite.md`.

## Definition of Done

Chacune passe, sortie visible (les commandes : l'`AGENTS.md` du projet, § Commandes) :

1. `tsc --noEmit`.
2. `lint --max-warnings 0` : `exhaustive-deps`, `incompatible-library` et `unsupported-syntax`
   sont en `warn` (vu sur eslint-plugin-react-hooks 7).
3. `test` ; sans test sur le chemin touché, le dire.
4. `knip`, ses deux passes (`setup.md` § knip).
5. `build`.

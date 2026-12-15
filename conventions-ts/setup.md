# Démarrer ou régler un projet

Lu à la création d'un projet, pour l'aligner sur le socle ou régler son tsconfig ou son lint. Les règles de tous les jours : `socle.md`.

## Le socle

Ce que chaque projet porte ; un écart s'écrit dans son `AGENTS.md`, avec sa raison.

- **TypeScript strict** : § TypeScript — config.
- **Le lint commun** : § ESLint.
- **Prettier**, dès qu'un humain écrit aussi dans le dépôt : son éditeur et l'agent sortent le
  même format, et un diff ne montre que le vrai changement.
- **Le paquet** de ce skill, et l'`AGENTS.md` : § La doc du projet.
- **knip** : § knip.
- **Un script `verif`** dans `package.json` (typecheck, lint, tests, `knip`, `format:check` s'il
  y a Prettier, et `sh .agents/skills/conventions-ts/scripts/check-agents.sh` là où le paquet est
  installé) : la vérif d'avant PR tient en une commande, le même nom partout, lancée sur le
  poste ; la CI la rejoue sur chaque PR d'un dépôt d'équipe, ailleurs seulement là où personne
  ne la lance (PR Dependabot), une étape par commande. Pas de hooks git : ils referaient le lint
  de `verif` ; un dépôt qui en a perd `.githooks/` et son script `prepare` à sa montée.
- **Les dépendances** (Dependabot, actions épinglées) :
  `references/pnpm-securite.md`.
- **Le merge** : squash seul et branche effacée au merge (GitHub → Settings → General → Pull
  Requests) : un commit par PR sur la base, le titre de la PR pour sujet ; un dépôt sans
  collaborateur, son message : « Pull request title and description » (`PR_BODY`), le pourquoi
  écrit une fois.

## TypeScript — config

En plus de `strict` (défaut depuis TS 6), activer dans `tsconfig.json` :

- **`noUncheckedIndexedAccess: true`**.
- **`erasableSyntaxOnly: true` + `verbatimModuleSyntax: true`** : `tsc` refuse `enum` (→ `as
  const` et une union de littéraux) et exige `import type`.

Garde-fous :
- Garder `moduleResolution: bundler`, défaut de Next et d'Expo : `node` est déprécié en TS 6 et
  supprimé en TS 7, `nodenext` vise Node, pas un bundler. Exception : un paquet du serveur que
  Node exécute tel quel (`references/api-socle.md` § Serveur).
- La version de `typescript` : `socle.md` § Tests et dépendances.

## ESLint

**Le lint de référence**, le même dans chaque projet : le preset du framework
(`eslint-config-next` ou `eslint-config-expo`), puis `eslint.mjs`, dans le dossier de ce skill,
puis les blocs du projet :

```js
import { conventions } from '@palatun/conventions-ts/eslint';

export default [
  ...preset,
  ...conventions({ dir: import.meta.dirname, type: 'next' }),
  ...blocsDuProjet,
];
```

`conventions({ dir, src, type, allow })` : ses options, leur sens et leurs défauts, dans la
JSDoc de `conventions()` (`eslint.mjs`) ; l'arbre de chaque `type` : son profil (`profils/`),
§ Squelette. `dir` : jamais `process.cwd()` ; `type`, obligatoire : `expo`, `next` ou `api` pour
une app (l'arbre, le verrou 3, `../` refusé hors d'`api`, et en `api` les verrous de tRPC :
`profils/api.md` § Procédures), `lib` pour un paquet partagé ou un outil (le socle seul) ;
`allow` : chaque chemin avec sa raison dans l'`AGENTS.md` du projet. Chaque message renvoie à la
ligne de sa règle, par son chemin dans le paquet installé.

Le code serveur ajoute, après `conventions()`, `...comportement({ dir: import.meta.dirname })`
(`dir` comme lui) ; ce qu'il tient : `profils/api.md` § Erreurs et journal.

Un `eslint.config` en CommonJS l'importe par `require()` (Node ≥ 22.12). Un dépôt qui l'importe
installe le paquet (§ La doc du projet). À sa montée, un bloc du projet que le paquet reprend
part, et ses gels se refont sous la règle du paquet (`eslint --suppress-rule <règle>`).

`eslint.mjs` porte ce qui est identique partout ; les plugins du preset suffisent, sauf pour
l'arbre, les noms, les directives et le design, que le paquet apporte (`eslint-plugin-boundaries`,
`eslint-plugin-check-file`, `@eslint-community/eslint-plugin-eslint-comments`, `@shadcn/lint`) ; du preset strict,
il n'apporte que la liste des règles (`typescript-eslint`) :
- **les verrous 1 et 2** d'`archi.md` § Règle d'import et verrou ;
- **pour une app** : l'arbre, les noms (`socle.md` § Organisation), le verrou 3, `../` hors du dossier et, en `next`,
  Cloudflare hors d'un `lib/` (`profils/next.md` § Squelette) ; `../` permis en `api` (sa raison :
  `structure()`, `eslint.mjs`) ; en `api`, un `fetch` sans délai ; en `next`, le design par
  `@shadcn/lint` (Tailwind 4, option `design` : `ferme` par défaut, `libre` pour un site), un
  `<button>`, `<select>`, `<textarea>` ou un import de Base UI ou Radix hors de `components/ui/`, un
  `.data.ts` sans `server-only` (`profils/next.md`) ; en `expo`, une couleur hors du thème, un ton ou une opacité en dur, une
  date hors du module de dates (libéré par un bloc de l'eslint.config du projet), un `Controller`
  ou un import de `@rn-primitives` hors de `components/ui/`, un `eslint-disable` de `react/forbid-elements` ou de `conventions-ts/headless` dans une feature, une primitive
  restylée hors de `components/ui/` (`shadcn/no-restyle` seul, sa mise en page permise ; son `contract`,
  un bloc du projet sans redéclarer le plugin, que le paquet pose), un pull-to-refresh sur
  `isRefetching`, une invalidation en `onSuccess`, une API dépréciée (`profils/expo.md` § UI, tests et
  secrets ; le pull-to-refresh et l'invalidation : `profils/expo.md` § Données) ;
- **pour tout type, le preset `strict-type-checked`** de typescript-eslint, moins ses règles qui
  sortaient plus de 20 erreurs dans un de nos dépôts (`COUPEES`, `eslint.mjs`). Le plugin qui les
  exécute reste celui du preset du projet : une seule version de `typescript-eslint` par dépôt,
  tenue par `pnpm dedupe --check` dans sa commande `verif`, sinon une règle que ce plugin ne
  connaît pas encore fait planter le lint ;
- **une directive `eslint-disable`** nomme sa règle et porte sa raison ; une directive inutile,
  le défaut d'ESLint la signale et `--max-warnings 0` la refuse ;
- **les promesses orphelines**, en `error` ; `onSubmit={handleSubmit(…)}` de
  React Hook Form passe tel quel, un handler `async` nu reste interdit par `socle.md`
  § TypeScript, sans lint, et `useEffect(async…)`, `tsc` le refuse ;
- **les imports de type** (autofix) : `verbatimModuleSyntax` laisse dans le JS émis une classe
  importée pour son seul type ;
- **`react/no-unescaped-entities` coupée** : JSX échappe au runtime ; apostrophes en clair.

Restent au projet, après `conventions()` :
- **le verrou 3 d'un `lib`** (`no-restricted-imports`) ; d'une app, seulement ce que sa stack
  y ajoute, comme les paquets de l'API dans l'app : `@<scope>/api` et `@<scope>/auth` en type seul
  (`allowTypeImports` de `@typescript-eslint/no-restricted-imports`), `@<scope>/db` jamais ;
- **`@tanstack/query/prefer-query-options` en `error`** s'il a TanStack Query : deux `queryFn` sur
  une même clé corrompent le cache sans erreur TS ;
- **un bouton est une primitive**, hors de `next` qui le pose : `react/forbid-elements` interdit
  l'élément natif (`button`, `Pressable` et les `Touchable*`) hors du dossier des primitives ; hors d'une feature, un cas légitime porte son
  `eslint-disable-next-line` et sa raison ; dans une feature, la variante ou la primitive qui manque
  se crée dans `components/ui/` (`profils/expo.md` § UI, tests et secrets) ;
- **son réglage du typed linting**, s'il en a un (`projectService: { allowDefaultProject }`
  pour un `.ts` hors tsconfig) : `conventions()` pose `projectService: true` et
  `tsconfigRootDir: dir`, et le dernier bloc gagne ;
- un écart, dans son `AGENTS.md` § Conventions, avec sa raison.

`react-hooks` recommended (règles du Compiler incluses) vient des deux presets ; à la main hors
d'eux, sans `eslint-plugin-react-compiler` en plus.

**Une règle qui s'active sur du code existant gèle ses violations** dans
`eslint-suppressions.json` (`eslint --suppress-rule <règle>`, l'outil d'ESLint pour ça) ; le code
neuf la suit, et une retouche vide le gel du fichier qu'elle touche
(`eslint --prune-suppressions`).

## knip

Un fichier, un export, un type ou une dépendance que plus rien n'utilise : `knip`
(https://knip.dev), épinglé, `knip.json` à la racine, lancé par `verif` en deux passes,
`"knip": "knip && knip --production --include files"` ; la seconde, sans les tests, voit un
fichier que seuls ses tests importent (un routeur retiré de `root.ts`).

Le plugin du framework trouve les entrées, sinon les `exports`, `main` et scripts du
`package.json` ; chaque app ou paquet pose son `project`, un motif fini par `!` valant aussi pour
la seconde passe (vu sur knip 6) :

| Type | Son bloc | Pourquoi |
| --- | --- | --- |
| `api`, `lib` | `"project": ["src/**/*.ts!"]` | |
| `expo` | `"entry": ["src/**/*.{web,ios,android,native}.{ts,tsx}!"]`, `"project": ["src/**/*.{ts,tsx,css}!"]`, `"ignoreExportsUsedInFile": true` | knip ne suit pas `x.web.tsx`, que Metro prend pour `./x` (vu sur knip 6) ; un `export` sur ce que son fichier utilise n'est pas du code mort |
| `next` | `"project": ["src/**/*.{ts,tsx,css}!"]`, `"ignoreExportsUsedInFile": true`, plus `"next": true` sur vinext | comme `expo` ; sans la dépendance `next`, son plugin dort (vu sur knip 6) |

`src/` y vaut le `src` passé à `conventions()` (à la racine : ses dossiers,
`{app,components,features,hooks,lib}/**`) ; un dossier de code hors de lui (le `worker/` d'une
app Workers) entre au même `project`.

Au projet : un monorepo, un bloc par paquet sous `workspaces`, une app hors des workspaces dans
`ignore` ; une aide que seuls des tests
importent, `"!<chemin>!"` dans son `project` ; un fichier généré, `ignore` ; un faux positif,
`ignoreBinaries`, `ignoreDependencies` ou le plugin coupé, sa raison dans l'`AGENTS.md`. La PR qui
installe knip vide ses constats ; un genre à plus de 20 constats passe en
`"rules": { "<genre>": "warn" }`, son retour en `error` tenu par une issue.

## Le contrat d'une API

Une API du type `api` que des apps installées appellent tient la compatibilité de ses inputs
(`profils/api.md` § Procédures) par `conventions-ts-contrat`, lancé du dossier de son paquet : il
lit `src/root.ts` (`appRouter`) avec le Zod du paquet, écrit `contrat.json` à côté du
`package.json` (commité avec le code, ignoré par Prettier), et lit `contrat-retraits.json`.

- **Les scripts** du paquet de l'API : `"contrat": "conventions-ts-contrat ecrire"` et
  `"contrat:check": "conventions-ts-contrat verifier"`, ce dernier dans `verif`.
- **Hors d'un script**, depuis ce dossier : `pnpm exec conventions-ts-contrat …`.
- **La CI de la release**, sur le tag de l'API, avant le déploiement, checkout en
  `fetch-depth: 0` : `conventions-ts-contrat compatible <tag en prod> HEAD` depuis ce dossier ;
  le tag en prod, celui du dernier déploiement réussi.
- **La première release**, sans tag en prod : l'étape sort en 0 sans lancer `compatible` (un
  `en_prod` vide, `exit 0` et une ligne au résumé du job).
- **Tout code non nul bloque** : 1, une rupture listée ; 2, l'usage, une révision inconnue,
  `contrat.json` illisible ou absent à `<ref>`, une erreur de git ou d'import du routeur.
- **Une rupture voulue**, la version minimale de l'app relevée au-dessus de la dernière qui s'en
  sert : une ligne de `contrat-retraits.json`,
  `{ "depuis": "<tag en prod>", "retrait": "<la rupture, avant « : »>", "raison": "…" }`, qui ne
  vaut que contre ce tag. Les sorties ne se comparent pas : relecture.

## La doc du projet

Chaque dépôt TS installe le paquet : `@palatun/conventions-ts` en devDependency, le même d'un
dépôt à l'autre, jamais retouché (une équipe qui a ses propres règles ne le reçoit pas). Dans son
`pnpm-workspace.yaml` : `@palatun/*` exclu du délai de pnpm (`references/pnpm-securite.md`,
`minimumReleaseAge`) et `verifyDepsBeforeRun: error`, qui fait refuser `pnpm verif` sur des
`node_modules` en retard sur le lockfile (vu sur pnpm 11).

L'`AGENTS.md` de la racine importe le socle et le profil de chaque app, depuis le paquet installé
(sous `apps/<app>/node_modules/` dans un monorepo) ; Claude Code les charge au démarrage s'ils
sont installés, pour un sous-agent aussi, et Codex lit la phrase qui les nomme :

```markdown
Les règles de code, du paquet installé. Absentes au démarrage (un worktree neuf) ou Codex :
`pnpm install`, puis les lire avant de coder.

@node_modules/@palatun/conventions-ts/socle.md
@apps/api/node_modules/@palatun/conventions-ts/profils/api.md
```

- La session se lance à la racine : lancée dans le dossier d'une app, l'import sort du dossier de
  travail et Claude Code le saute (vu sur Claude Code 2.1.332).
- Un import par app, à la racine, jamais dans l'`AGENTS.md` d'une app ni dans un `src/` : chargé
  seulement à la lecture d'un fichier du dossier, il manque au fichier créé sans lecture.
- `.agents/skills/conventions-ts` → `node_modules/@palatun/conventions-ts` donne aux agents les
  recettes (`references/`) et `scripts/check-agents.sh`, que `pnpm verif` lance.
- `verif-feature` et les autres skills de consigne arrivent par un plugin Claude Code partagé,
  déclaré dans `.claude/settings.json`, jamais modifiés dans le dépôt ; absents ou en retard :
  le demander à l'utilisateur (les commandes : README de `mklin-dev/palatun-skills`,
  § Installer). Ce qui est propre au projet va dans son `AGENTS.md`, § Conventions (les écarts
  aux règles) et § Flow (sa vérification).

```text
projet/
├── AGENTS.md                         ce que le code ne dit pas ; importe le socle et les profils
├── DESIGN.md                         s'il a une interface : son style, ses primitives s'il en a
├── docs/                             comment le système marche, un sujet par fichier
├── .agents/skills/                   les skills du projet, au chemin standard (release, grille)
│   └── conventions-ts/         →     lien vers node_modules/@palatun/conventions-ts
├── .claude/skills/<x>          →     lien vers .agents/skills/<x>, sauf conventions-ts
├── .claude/settings.json             le plugin des skills de consigne
├── .github/pull_request_template.md  sa section « Vérif » reçoit le bilan de verif-feature
└── lint + pnpm verif                 ce qui fait respecter les règles, pour tout le monde
                                      (preset, puis eslint.mjs du paquet : § ESLint)
```

`AGENTS.md`, dans cet ordre :

```markdown
# <projet>

> Ce fichier pilote l'agent. Le système (structure, hébergement, déploiement) vit dans `docs/`.

## Projet

<ce que c'est, pour qui, en trois lignes>

## Commandes

<install · un test seul · `verif` (typecheck, lint, format, tests) · build>

## Organisation

Par feature, selon `conventions-ts` (`archi.md`). Invariants, en trois à cinq lignes, tenus par
le lint :
- une feature n'importe jamais une autre ; le commun monte dans components/, hooks/, stores/
  ou lib/ ;
- le partagé n'importe ni features/ ni app/ ; seul l'accès aux données parle à la base.
<avec une API maison : « Feature de référence : `<feature>` » (`profils/api.md` § Squelette)>

## Conventions

<la phrase et les imports des règles de code (ci-dessus) ; avec une interface :
« UI : lire `DESIGN.md`, réutiliser `components/ui/` ; une primitive qui ne convient pas se
modifie, jamais doublée » ; puis chaque écart au skill, avec sa raison>

## Pièges

<ce qui trompe dans le code : un vieux motif à ne pas recopier, un dossier mort en apparence>

## Flow

Avant une PR : `verif-feature`.
<si besoin, lues par verif-feature : À risque (les chemins sensibles du projet) · En plus (une
étape propre, une grille par exemple : le skill ou la doc, et l'étape qui la lance)>

## Docs et skills

<docs/<sujet>.md · les skills du projet · dépôt partagé : « **Skills partagés** : le plugin
déclaré dans `.claude/settings.json`, jamais modifiés ici (`conventions-ts`, `setup.md` § La doc
du projet). »>
```

- **Court** : 200 lignes au plus, au-delà l'agent suit moins bien (Anthropic) ; tenu, avec la
  chaîne de Codex, par `scripts/check-agents.sh`. Une règle d'un
  seul paquet va dans l'`AGENTS.md` de ce paquet (monorepo) ou dans `docs/` ; pas d'`AGENTS.md`
  par feature.
- **Rien de ce que le code, le lint ou un skill dit déjà**, ni flow perso (un flow d'équipe,
  oui) : les règles de ce skill ne se recopient pas dans `AGENTS.md`, le skill les porte.
  Restent les invariants de § Organisation et les écarts du projet.
- **Ni historique, ni état, ni copie**, dans `AGENTS.md` comme dans `docs/` : ni récit, date
  de changement ou numéro de PR (`git log` les garde) ; ni état qui change (déployé, version en
  prod, surveillé : l'outil qui le montre) ; ni fait déjà écrit ailleurs (un renvoi `fichier`
  § Section). Un piège d'outil porte `(vu sur <paquet> <version>)`, pas une date.
- **Le paquet** : l'`AGENTS.md` de la racine importe ses règles (§ La doc du projet ; pas de lien
  `.claude/skills/` pour lui : il arriverait deux fois). Une version qui change le code (lint,
  scripts) monte tout de suite, une PR par dépôt (`pnpm update @palatun/conventions-ts`) ;
  une version de doc seule, et un oubli, arrivent par la PR de Dependabot, relue et mergée par un
  humain (`references/pnpm-securite.md`, réglage 4).
- **Une procédure** (release, vérif d'une PR) est un skill du projet dans `.agents/skills/`
  (le chemin standard), avec un lien dans `.claude/skills/` ; à effet de bord (release, déploiement) :
  `disable-model-invocation: true` (Claude), sinon l'agent peut la lancer seul.
- **`AGENTS.md` seul**, jamais de `CLAUDE.md` à côté : pour Claude Code, un `CLAUDE.md` masque
  l'`AGENTS.md`.
  Codex coupe sans prévenir une chaîne d'`AGENTS.md` trop longue (`scripts/check-agents.sh`).
- **`DESIGN.md`**, un par interface (à la racine, ou dans son app d'un monorepo) : un site,
  tokens en tête ; une app à primitives maison, leur catalogue et ses recettes d'écran, tokens
  restés dans le code.
- Une feature trop riche pour quelques lignes (sous-domaines, socle commun) a sa carte dans
  `docs/<feature>.md`, citée depuis § Docs et skills.
- Jamais d'`ARCHITECTURE.md` ni d'arborescence fichier par fichier : le code la montre, elle
  dérive. Un `docs/<sujet>.md` se cite par son chemin, jamais en `@import` : Codex ne le connaît
  pas (`scripts/check-agents.sh`) ; seuls les fichiers du paquet s'importent.
- Un renvoi vers ce skill nomme son fichier et sa section (`conventions-ts, profils/api.md § Squelette`) :
  le même script refuse une section qui n'existe plus, ou un chemin `conventions-ts/<fichier>.md`
  vers un fichier parti, dans les docs comme dans le code, hors d'un dossier `migrations/`.
- Vérifier un `AGENTS.md` : `/doctor prompt-audit` (consignes contradictoires, périmées, fichier
  cité absent).

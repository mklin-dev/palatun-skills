---
name: conventions-ts
description: >-
  Use when writing or reviewing TypeScript or React code, or starting or touching a Next.js or
  Expo app or an API (Hono, tRPC): TS config, ESLint, Zod, components, hooks, data fetching, cache, forms, tests, dates,
  Sentry, dependencies, a project's AGENTS.md, the Definition of Done, or adding a convention rule.
  Not needed outside code.
paths:
  - "**/*.{ts,tsx}"
  - "**/package.json"
  - "**/tsconfig*.json"
---

# conventions-ts — la méthode et l'index

Le paquet `@palatun/conventions-ts` dit les règles d'un projet TS et les fait tenir : une règle
tient en une ligne de registre, tenue par son verrou. Les règles elles-mêmes : `socle.md` et le
profil du dossier.

## Le registre

Chaque règle tient en une ligne d'un tableau `| Règle | Pourquoi | Verrou |`, dans le fichier de
son profil : `socle.md` pour tout projet TS, un fichier par `type` (`api`, `expo`, `next`).

- **Verrou** : `lint <règle>` (une règle que `eslint.mjs` pose pour ce profil ; posée par deux
  blocs, la ligne nomme aussi le sien), `tsc`, `test <fichier>`, `hook <nom>`, ou `relecture` (le
  jugement, ce qu'aucun outil ne voit). Une ligne `lint` dit ce que sa règle tient, rien de plus.
- **Une règle mécanique prend la règle de lint standard qui existe** ; sans elle, elle reste en
  `relecture` sur un bug vécu, sinon elle part. Sans verrou, elle ne s'écrit pas : elle attend le
  sien. Une décision d'outil ou un piège de version entre sur sa doc amont.
- **Une règle entre avec sa preuve**, dans son pourquoi : un bug vécu (`vécu en <sha>`, le commit
  du correctif, sans le nom du dépôt : le paquet est public) ou la doc amont d'une décision ; une
  préférence vue une seule fois n'entre pas. Un garde-fou (interdit, suppression, secret) ne sort
  jamais par ce critère.
- **Une ligne liée à une version** porte `(vu sur <paquet> <majeure>)`, un fait sans paquet
  `(vérifié le AAAA-MM-JJ)` ; sans marqueur, la règle est censée durer.
- **Le message d'un verrou dit comment corriger** et cite la ligne du registre.
- **Un écart d'un projet** s'écrit dans son `AGENTS.md`, avec sa raison (`setup.md` § La doc du
  projet).

`tests/registre.test.mjs` tient le registre et le lint ensemble : chaque `lint` cite une règle
active du preset pour son profil (le socle : une règle des trois), chaque bloc qui pose une règle
est cité par une ligne, chaque fichier sous son plafond (`socle.md` 8 Kio, un profil 10 Kio).
Chaque verrou écrit par le paquet voit rougir sa faute : `tests/verrous.test.mjs` ; le preset de
typescript-eslint a les siens.

## Le chargement

- **Le socle** : injecté dès qu'un `.ts` est lu, par une rule à `paths` (sur le poste, le lien
  `~/.claude/rules/conventions-ts.md` → `socle.md`).
- **Le profil**, à côté du code de son type, lien vers le fichier du paquet installé (la version
  de son lint), jamais par `@import` :
  - un paquet à `src/` : `<paquet>/src/AGENTS.md` ; Claude Code l'injecte à la lecture d'un
    fichier du dossier, pour l'agent principal comme pour un sous-agent, et le voisin reste hors
    du contexte ;
  - une app à la racine (`src: '.'`, son `AGENTS.md` est celui du projet) :
    `.claude/rules/conventions-<type>.md`, une rule sans `paths`, chargée au démarrage ;
  - jamais une rule à `paths` dont le corps fait `@import` : l'import se charge au démarrage, quel
    que soit le dossier (vérifié le 2026-11-27, sur Claude Code 2.1.332) ;
  - Codex : l'`AGENTS.md` du projet nomme le profil de chaque dossier.
- **Une recette** (`references/`) : lue sur renvoi, pour un geste rare.

## Les fichiers

- `socle.md` : les règles de tout projet TS, React compris.
- `profils/api.md` · `profils/expo.md` · `profils/next.md` : le profil d'une API maison, d'une
  app Expo, d'une app Next.
- `archi.md` : l'organisation d'une app par feature, à lire avant d'en ranger une.
- `setup.md` : socle d'un projet, tsconfig, lint, hooks, `AGENTS.md` et docs d'un projet.
- `references/` : Sentry, pnpm, la base, socle d'une API, d'une app Expo et d'une app Next, cas rares de React.
- `eslint.mjs` : le lint commun (`setup.md` § ESLint) ; `hooks/` : les hooks git.
- `sources.md` : d'où vient chaque règle des fichiers d'un type ; dans le dépôt du skill, pas
  dans le paquet installé.

Ces fichiers sont à côté (`~/.claude/skills/conventions-ts/`, sinon
`.agents/skills/conventions-ts/` du dépôt). Un renvoi vers un autre skill ne vaut que là où il est
installé.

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
  blocs, la ligne nomme aussi le sien), `tsc`, `test <fichier ou bin du paquet>`, ou
  `relecture` (le jugement, ce qu'aucun outil ne voit). Une ligne `lint` dit ce que sa règle tient, rien de plus.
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
Chaque verrou écrit par le paquet voit rougir sa faute : `tests/verrous.test.mjs`, et
`tests/contrat.test.mjs` pour `conventions-ts-contrat` ; le preset de typescript-eslint a les
siens.

## Le chargement

- **Le socle et les profils** : importés par l'`AGENTS.md` de la racine du projet, depuis le
  paquet installé (la version de son lint) ; chargés au démarrage, pour un sous-agent aussi, la
  session lancée à la racine ; absents (worktree neuf) ou Codex : lus après `pnpm install`. La recette et ses limites :
  `setup.md` § La doc du projet ; `scripts/check-agents.sh` refuse un import introuvable.
- **Une recette** (`references/`) : lue sur renvoi, pour un geste rare.

## Les fichiers

- `socle.md` : les règles de tout projet TS, React compris.
- Un profil par type d'app (`conventions({ type })`), sa recette dans `references/` :

| Type | Profil | Recette | Design |
| --- | --- | --- | --- |
| `next` | `profils/next.md` | `references/next-socle.md` | `ferme` (défaut, un logiciel) ou `libre` (un site), un bouton, un `<select>`, un `<textarea>`, la lib headless par la primitive |
| `expo` | `profils/expo.md` | `references/expo-socle.md` | le thème, les primitives de `components/ui/` |
| `api` | `profils/api.md` | `references/api-socle.md` | aucun |

- `archi.md` : l'organisation d'une app par feature, à lire avant d'en ranger une.
- `setup.md` : socle d'un projet, tsconfig, lint, knip, `AGENTS.md` et docs d'un projet.
- `references/` : les recettes ci-dessus, Sentry, pnpm, la base, cas rares de React.
- `eslint.mjs` : le lint commun (`setup.md` § ESLint).
- `plop/` : le générateur d'une API maison (`references/api-socle.md` § Le générateur).
- `contrat/` : le contrat des inputs d'une API (`setup.md` § Le contrat d'une API).
- `sources.md` : d'où vient chaque règle des fichiers d'un type ; dans le dépôt du skill, pas
  dans le paquet installé.

Ces fichiers sont à côté (`~/.claude/skills/conventions-ts/`, sinon
`.agents/skills/conventions-ts/` du dépôt). Un renvoi vers un autre skill ne vaut que là où il est
installé.

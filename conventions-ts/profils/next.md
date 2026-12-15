# Le profil next — une app web Next.js (App Router)

Les règles d'une app web, en plus de `socle.md` ; ce que dit la doc de Next n'y est pas. Avant de
coder du Next : la doc de la version installée, `node_modules/next/dist/docs/` (en monorepo, celle
de l'app). Monter l'app, config, gabarits, en-têtes, vinext : `references/next-socle.md` ; la
base : `references/base.md` ; auth, rôles, jobs, audit : `profils/api.md`,
`references/api-socle.md` (sans Hono ni tRPC).

## Squelette

```text
src/
├── app/                  les fichiers de convention de Next (page, layout, route…), dossiers privés _x/
├── features/<feature>/   ses fichiers (archi.md § Où je mets ce fichier), puis components/ hooks/ lib/ __tests__/
├── components/  hooks/   le partagé, dès 2 features
├── stores/               l'état client global, jamais de données serveur
├── lib/                  db/, auth/, env, ce qui enveloppe une lib ou Cloudflare
└── proxy.ts  instrumentation.ts  instrumentation-client.ts  sentry.*.config.ts
```

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Hors de cet arbre, un fichier est refusé | le message dit où le ranger | lint `conventions-ts/arbre` |
| Les features restent isolées, le partagé à sens unique | une feature se retire sans toucher les autres | lint `import/no-restricted-paths` |
| Hors du dossier courant, l'import passe par `@/…` ; `cloudflare:*` et `@opennextjs/cloudflare` dans un `lib/` seulement | les pages et les actions restent du Next standard | lint `conventions-ts/imports`, `conventions-ts/imports-lib` |
| `drizzle-orm` et `pg` dans un `*.data.ts` ou `lib/db/` seulement | un accès aux données à part (guide data-security) | lint `conventions-ts/acces` |

## Données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Le site est le seul client de sa base ; un Route Handler sert seulement un webhook, un callback OAuth ou une réponse non HTML ; une API externe : la fonction qui l'appelle tient lieu de `.data.ts` | le reste du motif : guides data-security et backend-for-frontend | relecture |
| Un `.data.ts` commence par `import 'server-only'` | importé côté client, il fait échouer le build (guide data-security) | lint `conventions-ts/server-only` |
| Un `.data.ts` (ou un `lib/db/<entité>.ts` lu par plusieurs features, `server-only` en tête aussi) vérifie l'autorisation, reçoit la connexion en 1er paramètre et `actor` en 2e ; aucune requête ne passe ailleurs sur cette connexion | le dernier filet, même si l'action se trompe | relecture |
| L'org et l'identité viennent d'`actor`, que rend une garde de `lib/auth/`, jamais de `params` ni du client ; une action prend un ID et le changement, le reste est relu | sinon une URL ouvre l'objet d'un autre (IDOR, guide data-security) | relecture |
| Ce qui part au navigateur est un littéral annoté champ par champ, jamais un spread ; les colonnes lues, une constante nommée, jamais `db.select()` nu | une colonne lue en trop part dans la page (guide data-security) | relecture |

## Actions

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| La garde d'autorisation vit dans `lib/auth/`, sans directive, et rend une union discriminée | chaque export d'un fichier `'use server'` est un endpoint public (directive use-server) | relecture |
| Pas d'`emailAndPassword` dans la config de Better Auth | la connexion passe par un code : `references/api-socle.md` § Auth | lint `conventions-ts/mot-de-passe` |
| Une action suit l'ordre du gabarit (`references/next-socle.md` § Les gabarits), l'autorisation d'abord | « Treat every action as an untrusted entry point » (guide server-actions) | relecture |
| Un refus attendu revient en `{ error }`, jamais un throw, une écriture à 0 ligne ou une contrainte refusée (23503, 23505) comprise ; le `catch` au bord de l'action appelle d'abord `unstable_rethrow(error)`, envoie à Sentry, rend un message générique | un throw efface la saisie ; un `catch` nu avale une redirection (vu sur next 16), vécu en 48b7c411 | relecture |

## Rendu, erreurs et cache

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Hors du bord d'action, un imprévu serveur lève, lecture comprise : `onRequestError` l'envoie, un `error.tsx` par section l'affiche ; un bloc d'appoint qui se dégrade : sa boundary `catchError` (`next/error`) | une panne n'est pas un vide ; `catchError` laisse passer `redirect` et `notFound` (vu sur next 16) | relecture |
| `'use cache'` pour un référentiel, une API externe ou une lenteur mesurée, jamais une donnée métier partagée ; écrite par une action : `updateTag(tag)` ; une action relit fraîche ce dont dépend son écriture ; par utilisateur ou par org, une fonction cachée non exportée prend l'id, sans connexion injectée, l'export résout `actor` ; ni secret ni donnée perso en clé ou en tag | une donnée à jour ne se cache pas (guide caching) ; `refresh()` n'invalide pas le cache (guide server-actions) ; exportée, elle servirait l'id d'un autre ; une clé est stockée en clair (vu sur next 16) | relecture |
| Le proxy n'est pas une sécurité : redirections, rewrites, lecture de cookie, ni base ni appel externe ; l'action revérifie session et droits | un matcher qui exclut un chemin saute aussi ses Server Functions (convention proxy) | relecture |
| `import 'server-only'` en tête de tout module qui touche un secret ; `NEXT_PUBLIC_*` n'en porte jamais | la variable part dans le bundle client (guide data-security) | relecture |

## UI et tests

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une couleur vient des tokens du CSS, une classe s'écrit en entier ; seule une primitive de `components/ui/` se restyle. `design: 'ferme'` (défaut, un logiciel) : espacements et classes aussi, seul un gabarit de grille (`grid-cols-[…]`) en valeur arbitraire ; `'libre'` (un site fait main) : classes maison, valeurs arbitraires et `style` permis | le lint lit les tokens du CSS (vu sur @shadcn/lint 0) | lint `conventions-ts/design` |
| Un bouton, un `<select>`, un `<textarea>` passent par la primitive de `components/ui/` que nomme le `DESIGN.md` ; un contrôle qui n'en est pas un (interrupteur, carte pressable) porte sa directive et sa raison | vécu : 153 champs et boutons refaits, 4 `Button` divergés à un audit | lint `react/forbid-elements` |
| La lib headless (Base UI, Radix) ne s'importe que dans `components/ui/` : la primitive s'y ajoute ou s'y étend | vécu : 6 imports à un audit | lint `conventions-ts/headless` |
| L'accès aux données se teste en unitaire, connexion injectée ; chaque export `'use server'` appelé sans session rend un refus, hors la liste `PUBLIC` du test ; un parcours critique par lot, en e2e | une base de test remplace la vraie ; Vitest ne rend pas un Server Component async (guide testing) | relecture |

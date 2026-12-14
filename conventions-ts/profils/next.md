# Le profil next — une app web Next.js (App Router)

Les règles d'une app web, en plus de `socle.md` ; ce que dit la doc de Next n'y est pas. Avant de
coder du Next : la doc de la version installée, `node_modules/next/dist/docs/` (en monorepo, celle
de l'app). Monter l'app, config, gabarits, en-têtes, vinext : `references/next-socle.md` ; la
base : `references/base.md`.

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
| Sur une lecture en panne (`failed`), le Server Component `throw` avant tout `notFound()` ; un endpoint rend un message générique | une panne n'est pas un vide (`archi.md` § Lectures) | relecture |

## Actions

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| La garde d'autorisation vit dans `lib/auth/`, sans directive, et rend une union discriminée | chaque export d'un fichier `'use server'` est un endpoint public (directive use-server) | relecture |
| Une action suit l'ordre du gabarit (`references/next-socle.md` § Les gabarits), l'autorisation d'abord | « Treat every action as an untrusted entry point » (guide server-actions) | relecture |
| Un refus attendu revient en `{ error }`, jamais un throw ; le `catch` au bord de l'action appelle d'abord `unstable_rethrow(error)`, envoie à Sentry, rend un message générique | un throw efface la saisie ; un `catch` nu avale une redirection (vu sur next 16), vécu en 48b7c411 | relecture |

## Rendu, erreurs et cache

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Hors des deux `catch` (lecture, bord d'action), un imprévu côté serveur ne s'attrape pas : `onRequestError` l'envoie ; au rendu, un `error.tsx` par section | convention error (vu sur next 16) | relecture |
| `'use cache'` par utilisateur ou par org : une fonction cachée non exportée prend l'id et ouvre sa connexion (ses arguments sont sérialisés : la seule sans connexion injectée), l'export du `.data.ts` résout `actor` et ne lui passe que l'id ; jamais de secret ni de donnée perso en clé ou en tag | exportée, elle servirait l'id d'un autre ; une clé est stockée en clair (guide authentication-with-cache-components, vu sur next 16) | relecture |
| Fraîcheur selon le coût d'une donnée périmée : référence → statique ou `cacheLife('hours')` ; liste métier → `cacheLife('minutes')` ; état volatile ou lu par une écriture → rendu frais, relu dans l'action | fonction cacheLife (vu sur next 16) | relecture |
| Le proxy n'est pas une sécurité : redirections, rewrites, lecture de cookie, ni base ni appel externe ; l'action revérifie session et droits | un matcher qui exclut un chemin saute aussi ses Server Functions (convention proxy) | relecture |
| `import 'server-only'` en tête de tout module qui touche un secret ; `NEXT_PUBLIC_*` n'en porte jamais | la variable part dans le bundle client (guide data-security) | relecture |

## UI et tests

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Une couleur vient des tokens du CSS, une classe s'écrit en entier ; seule une primitive de `components/ui/` se restyle. `design: 'ferme'` (défaut, un logiciel) : espacements et classes aussi, seul un gabarit de grille (`grid-cols-[…]`) en valeur arbitraire ; `'libre'` (un site fait main) : classes maison, valeurs arbitraires et `style` permis | le lint lit les tokens du CSS (vu sur @shadcn/lint 0) | lint `conventions-ts/design` |
| Un bouton passe par la primitive de `components/ui/` que nomme le `DESIGN.md` ; un contrôle qui n'en est pas un (interrupteur, carte pressable) porte sa directive et sa raison | vécu : 144 `<button>` refaits, 4 `Button` divergés à un audit | lint `react/forbid-elements` |
| L'accès aux données se teste en unitaire, connexion injectée | une base de test la remplace, sans réseau | relecture |

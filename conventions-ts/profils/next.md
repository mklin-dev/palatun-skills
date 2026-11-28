# Le profil next — une app web Next.js (App Router)

Les règles d'une app web : elles complètent `socle.md`, sous la même forme. Pour monter
l'app ou régler son socle (`next.config`, proxy, sécurité, cache, Workers, exemples de code) :
`references/next-socle.md`, lu à ce moment-là ; la base (connexion, schéma, migrations) et un
envoi de fichier : `references/base.md`. Ces fichiers sont ceux du paquet
`@palatun/conventions-ts`. Avant de coder du Next : la doc de la version installée,
`node_modules/next/dist/docs/` de l'app, en monorepo (https://nextjs.org/docs/app/guides/ai-agents).

## Squelette

```text
src/
├── app/                  les fichiers de convention de Next (page, layout, route…), dossiers privés _x/
├── features/<feature>/   <Feature>Template.tsx, <entité>.data.ts, <entité>.actions.ts,
│                         <entité>.schema.ts, puis components/ hooks/ lib/ __tests__/
├── components/  hooks/   le partagé, dès 2 features
├── stores/               l'état client global, jamais de données serveur
├── lib/                  db/, auth/, env, ce qui enveloppe une lib ou Cloudflare
└── proxy.ts  instrumentation.ts  instrumentation-client.ts  sentry.*.config.ts
```

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Hors de cet arbre, un fichier est refusé : dans `app/`, seuls les noms de convention de Next et un dossier `_privé/` | https://nextjs.org/docs/app/getting-started/project-structure | lint `boundaries/no-unknown-files` |
| Les features restent isolées, le partagé à sens unique ; `app/` ne lit aucun sous-dossier d'une feature | une feature se retire sans toucher les autres | lint `import/no-restricted-paths` |
| Sorti du dossier courant, l'import passe par `@/…`, jamais par `../` ; `cloudflare:*` et `@opennextjs/cloudflare` s'importent dans un `lib/` seulement | les pages et les actions restent du Next standard | lint `conventions-ts/imports`, `conventions-ts/imports-lib` |
| `drizzle-orm` et `pg` s'importent dans un `*.data.ts` ou `lib/db/` seulement, tests et `drizzle-orm/zod` à part | un accès aux données à part : https://nextjs.org/docs/app/guides/data-security | lint `conventions-ts/acces` |

## Données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Le site est le seul client de sa base : il lit par `<entité>.data.ts`, écrit par une Server Action ; une API externe : la fonction qui l'appelle prend la place du `.data.ts` | « we recommend creating a dedicated Data Access Layer » (même guide) | relecture |
| Un `.data.ts`, comme un `lib/db/<entité>.ts` lu par plusieurs features, porte `import 'server-only'` en 1re ligne, vérifie l'autorisation, reçoit la connexion en 1er paramètre et `actor` en 2e ; aucune requête écrite ailleurs sur la connexion reçue | le dernier filet, même si l'action se trompe ; le lint ne voit que l'import de l'ORM | relecture |
| L'org et l'identité viennent d'`actor`, rendu par une garde de `lib/auth/` depuis la session ; jamais de `params` ni du client : une action prend un ID et le changement, le reste est relu | sinon une URL ouvre l'objet d'un autre (IDOR, même guide) | relecture |
| Ce qui part au navigateur est un littéral annoté champ par champ, jamais un spread ; les colonnes lues sont une constante nommée, jamais `db.select()` nu | « Return safe, minimal Data Transfer Objects » (même guide) | relecture |
| Une lecture en panne rend un drapeau `failed` et envoie elle-même l'erreur à Sentry ; le Server Component `throw` avant tout `notFound()`, un endpoint rend un message générique | une panne n'est pas un vide | relecture |

## Actions

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `'use server'` en tête d'un `<entité>.actions.ts`, jamais inline dans un composant | chaque export est un endpoint public : https://nextjs.org/docs/app/api-reference/directives/use-server | relecture |
| Une action suit cet ordre : autorisation, validation (`safeParse`), règle métier, accès aux données, traduction du refus, revalidation, retour | « Treat every action as an untrusted entry point » : https://nextjs.org/docs/app/guides/server-actions | relecture |
| Une garde vit dans `lib/auth/`, sans directive, et rend une union discriminée | exportée d'un fichier `'use server'`, elle deviendrait un endpoint | relecture |
| Un refus attendu revient en `{ error }` ; au bord de l'action, un `catch` appelle `unstable_rethrow(error)` d'abord, envoie à Sentry, puis rend un message générique | un throw efface la saisie ; un `catch` nu avale une redirection (vu sur next 16), vécu en 48b7c411 | relecture |
| La revalidation se fait dans l'action, après le succès : `updateTag` ou `refresh()` de `next/cache` ; jamais `router.refresh()` côté client ensuite. Hors action (webhook, Route Handler) : `revalidateTag(tag, profil)` | écriture, invalidation et rendu en un aller-retour (même guide, vu sur next 16) | relecture |
| Une Server Action écrit, depuis son propre front ; un Route Handler sert un webhook, un callback OAuth ou une réponse non HTML ; un Server Component appelle la donnée, jamais son propre Route Handler | les actions partent une à une : https://nextjs.org/docs/app/guides/backend-for-frontend | relecture |

## Rendu, erreurs et cache

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Hors du `catch` d'une lecture et de celui au bord d'une action, un imprévu côté serveur ne s'attrape pas : `onRequestError` l'envoie ; au rendu, un `error.tsx` par section, avec « Réessayer » (`retry` ; `reset` sous vinext), qui appelle `Sentry.captureException` si l'app a le SDK navigateur ; un contenu absent : `notFound()` | https://nextjs.org/docs/app/api-reference/file-conventions/error (vu sur next 16 et vinext 1) | relecture |
| `<Suspense>` au plus près de ce qui attend, avec un squelette à la forme du contenu, ni spinner plein écran ni squelette générique ; `loading.tsx` seulement pour une page vide sans ses données, jamais sur une page prérendue servie par vinext | `loading.tsx` remplace toute la page ; sous vinext sa coquille est rendue à chaque préchargement (vu sur vinext 1) | relecture |
| Rien n'est caché par défaut ; `'use cache'` seulement sur une lecture sans dimension utilisateur ; par utilisateur ou par org : `cache()` de React, dans un même rendu | cachée, elle servirait les lignes de l'un à un autre : https://nextjs.org/docs/app/api-reference/directives/use-cache (vu sur next 16) | relecture |
| Un scope caché ne lit ni cookies, ni headers, ni `searchParams`, même par un helper ; jamais de secret en clé ni en tag | l'erreur peut passer le build et tomber en prod (même page, vu sur next 16) | relecture |
| La fraîcheur suit ce que coûte une donnée périmée : contenu de référence, statique (`generateStaticParams`), sinon `cacheLife('hours')` ; liste métier, `cacheLife('minutes')` ; état volatile ou lecture dont dépend une écriture, rendu frais et relue dans l'action, jamais un cache court | https://nextjs.org/docs/app/api-reference/functions/cacheLife, https://nextjs.org/docs/app/api-reference/functions/generate-static-params (vu sur next 16) | relecture |
| Le proxy n'est pas une sécurité : redirections, rewrites, lecture de cookie, ni base ni appel externe ; la frontière est l'action, qui revérifie session et droits | un matcher qui exclut un chemin saute aussi ses Server Functions : https://nextjs.org/docs/app/api-reference/file-conventions/proxy | relecture |
| `import 'server-only'` en tête de tout module qui touche un secret ; `NEXT_PUBLIC_*` n'en porte jamais | la variable part dans le bundle client (guide data-security) | relecture |

## UI et tests

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| shadcn n'a pas de commande de mise à jour : `add <composant> --diff`, puis `--overwrite`, git en filet, pas d'outil maison | https://ui.shadcn.com/docs/cli (vu sur shadcn 4) | relecture |
| Un Server Component async se teste en E2E ; en unitaire : schémas, fonctions pures, accès aux données (connexion injectée), composants client | Vitest ne les rend pas : https://nextjs.org/docs/app/guides/testing/vitest (vu sur next 16) | relecture |

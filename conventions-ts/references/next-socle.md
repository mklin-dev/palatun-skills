# App Next — le socle

> Lu à la création d'une app Next et avant de toucher à son socle (config, proxy, en-têtes, cache,
> images, hébergement, gabarits de code), sur renvoi de `profils/next.md`, qui porte les règles
> de tous les jours. La base (connexion, migrations, schéma, auth, fichiers) : `references/base.md`.

## Config et fichiers de Next

- `agentRules: false` dans `next.config` : sinon `next dev` lancé sous un agent insère son bloc
  dans l'`AGENTS.md` de l'app
  (https://nextjs.org/docs/app/api-reference/config/next-config-js/agentRules, vu sur next 16).
- `proxy.ts` et `instrumentation.ts` vivent au niveau de `app/` : dans `src/` si le projet en a
  un, à la racine sinon (https://nextjs.org/docs/app/api-reference/file-conventions/proxy) ;
  laissés à la racine d'un projet à `src/`, ils ne seraient pas chargés (déduction). `proxy.ts`
  remplace `middleware.ts`, déprécié : export `proxy`, runtime `nodejs` seul
  (https://nextjs.org/docs/app/guides/upgrading/version-16, vu sur next 16).
- Le matcher du proxy : à exclusion explicite (assets, images, statiques).
- `global-error.tsx` porte son `<html>` et son `<body>`.
- Avant d'ajouter un endpoint, l'inventaire ne se fie pas au nom des fichiers :
  `git grep --untracked -lE "['\"]use server['\"]" -- '*.ts' '*.tsx'` et
  `git ls-files -co --exclude-standard '*/route.ts'`. Sans ancre `^` : une action inline sur une
  ligne compte aussi.

## Les gabarits

```ts
// features/invoices/invoices.data.ts
import 'server-only'          // ← 1re ligne, toujours

export type InvoicesRead = { invoices: Invoice[]; failed: boolean }

export async function listInvoices(db: Db, actor: Actor): Promise<InvoicesRead> {
  try {
    const rows = await db.select(INVOICE_COLUMNS).from(invoices)
      .where(eq(invoices.orgId, actor.orgId))
      .orderBy(desc(invoices.createdAt), desc(invoices.id)).limit(100)
    return { invoices: rows.map(toInvoice), failed: false }
  } catch (error) {
    Sentry.captureException(error)             // avalée ici, donc envoyée ici
    return { invoices: [], failed: true }      // panne ≠ vide
  }
}
```

```ts
// features/invoices/invoices.actions.ts
'use server'                        // ⚠️ expose tous les exports de ce fichier
export async function updateInvoice(input: unknown) {
  try {
    const actor = await requireManager()               // 1. autorisation (garde, early-return)
    if (!actor.ok) return { error: 'Accès refusé' }
    const parsed = invoiceSchema.safeParse(input)      // 2. validation (<entité>.schema.ts)
    if (!parsed.success) return { error: 'Données invalides' }
    // 3. règle métier nécessitant une requête
    const res = await updateInvoiceRow(await getDb(), actor, parsed.data)  // 4. accès aux données
    if (res.failed) return { error: 'Enregistrement impossible' }       // 5. traduction
    refresh()                                                           // 6. revalidation (next/cache)
    return {}                                                           // 7. retour
  } catch (error) {                     // le bord : ce que rien n'a traduit plus haut
    unstable_rethrow(error)             // d'abord : une redirection repart (next/navigation)
    Sentry.captureException(error)
    return { error: 'Enregistrement impossible' }     // message générique, jamais l'erreur
  }
}
```

- Ce que plusieurs features lisent monte dans `lib/db/<entité>.ts`, à la même forme ; Better
  Auth, dans `lib/auth/`, passe par son adapter.
- `<form action={fn}>` se réinitialise à la fin de la transition, même sur une erreur de
  validation rendue (https://react.dev/reference/react-dom/components/form) : un formulaire
  pré-rempli passe par `onSubmit` (React Hook Form, `socle.md` § React).
- Lecture au clic par une action, à réserver aux données sensibles : un état `loaded` distinct de
  `loading`, un `requestId` pour ignorer une réponse tardive, la garde `if (!loaded) return` dans
  la soumission.
- Depuis un webhook qui doit expirer tout de suite : `revalidateTag(tag, { expire: 0 })`
  (https://nextjs.org/docs/app/api-reference/functions/revalidateTag, vu sur next 16).

## Erreurs et Sentry

- `error.tsx` et `global-error.tsx` appellent `Sentry.captureException` dans un `useEffect`, si
  l'app a le SDK navigateur : une erreur attrapée par une boundary n'arrive pas seule à Sentry
  (https://docs.sentry.io/platforms/javascript/guides/nextjs/capturing-errors/).
- Observabilité : instrumentation client, serveur (`register` et `onRequestError`),
  `global-error.tsx`, wrapper de build pour les sourcemaps ; le reste : `references/sentry.md`.

## Cache

- `'use cache'` vient avec l'option `cacheComponents`, que `create-next-app` active (vu sur next
  16.5) : la lire dans
  la doc de la version installée avant d'en dépendre. vinext ne la gère qu'en partie :
  `npx vinext check`, sinon couper l'option (vu sur vinext 1).
- Avec `cacheComponents`, `dynamicParams` est interdit et `generateStaticParams` rend au moins un
  paramètre (https://nextjs.org/docs/app/api-reference/functions/generate-static-params, vu sur
  next 16).
- Une page qui doit suivre l'état sans écriture (tableau de bord) : un petit composant client
  appelle `router.refresh()` au retour sur l'onglet (`visibilitychange`), et au besoin sur un
  intervalle d'au moins 60 s tant que l'onglet est visible ; un bouton « Rafraîchir » fait le
  même appel. Les Server Components relisent leurs données, l'état client reste.

## Sécurité

```text
proxy.ts               redirection optimiste par cookie  → confort, jamais une sécurité
action / handler       session + droits revérifiés       → la frontière
accès aux données      dernier filet, filtre par actor   → même si le handler se trompe
```

- En-têtes à coût nul : `X-Content-Type-Options: nosniff`, `Referrer-Policy`, et les 4 directives
  CSP sans nonce (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`). Un CSP à nonce force le rendu dynamique de toutes les pages et ne va pas
  avec le prérendu partiel (PPR) ; la même page donne une alternative qui garde le statique,
  encore expérimentale : un CSP à hash, par SRI
  (https://nextjs.org/docs/app/guides/content-security-policy, vu sur next 16). Vitrine → CSP
  statique ; app à données personnelles → nonce, en assumant le coût.
- **Plusieurs instances** (VPS, répliques) : la clé de chiffrement des Server Actions a la même
  valeur partout, et `deploymentId` couvre le client resté sur l'ancien build ; sinon « Failed to
  find Server Action », en prod seulement. Derrière un reverse-proxy, déclarer
  `experimental.serverActions.allowedOrigins` (https://nextjs.org/docs/app/guides/self-hosting,
  vu sur next 16).

## UI et styles

- Tailwind CSS-first : un `@import`, la config dans `@theme`. ⚠️ Un fichier de config JS n'est
  plus auto-détecté : sans directive `@config` explicite, il est ignoré et les tokens
  disparaissent (https://tailwindcss.com/docs/upgrade-guide, vu sur tailwindcss 4).
- shadcn : la primitive se fige à l'init, pas de migration de primitive sur un projet vivant ;
  `lib/utils.ts` (`cn()`) reste où l'outil l'écrit.

## Sur Workers (vinext)

- Tout ce qui touche Cloudflare vit dans un `lib/` (`profils/next.md` § Squelette) ; à part,
  `wrangler.jsonc`, `vite.config.ts`, `worker/index.ts` et `public/_headers`.
- Images : le binding Cloudflare Images remplace Sharp (compteur de variantes par compte,
  aucun cache, `formats` jamais lu, `public/_headers` obligatoire). En dev, vinext sert l'image d'origine : une image se juge sur le Worker déployé.
  Une qualité hors de `images.qualities` est arrondie à la plus proche, comme sous Next ; seule
  une URL `/_next/image` appelée en direct est refusée (vu sur vinext 1).

## Tests

- Alias `server-only` / `client-only` vers un module vide dans la config de test.

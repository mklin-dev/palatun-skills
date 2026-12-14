# App Next — le socle

> Lu sur renvoi de `profils/next.md`, à la création d'une app Next et avant de toucher à son
> socle ; ce que dit la doc de Next n'y est pas. La base : `references/base.md`.

## Config et fichiers de Next

- `agentRules: false` dans `next.config` : sinon `next dev` lancé sous un agent insère son bloc
  dans l'`AGENTS.md` de l'app
  (https://nextjs.org/docs/app/api-reference/config/next-config-js/agentRules, vu sur next 16).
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

- `<form action={fn}>` se réinitialise à la fin de la transition, même sur une erreur de
  validation rendue (https://react.dev/reference/react-dom/components/form) : un formulaire
  pré-rempli passe par `onSubmit` (React Hook Form, `socle.md` § React).
- Lecture au clic par une action, à réserver aux données sensibles : un état `loaded` distinct de
  `loading`, un `requestId` pour ignorer une réponse tardive, la garde `if (!loaded) return` dans
  la soumission.

## Erreurs et Sentry

- `error.tsx` et `global-error.tsx` appellent `Sentry.captureException` dans un `useEffect`, si
  l'app a le SDK navigateur : une erreur attrapée par une boundary n'arrive pas seule à Sentry
  (https://docs.sentry.io/platforms/javascript/guides/nextjs/capturing-errors/).
- Observabilité : instrumentation client, serveur (`register` et `onRequestError`),
  `global-error.tsx`, wrapper de build pour les sourcemaps ; le reste : `references/sentry.md`.

## Cache

- Une page qui doit suivre l'état sans écriture (tableau de bord) : un petit composant client
  appelle `router.refresh()` au retour sur l'onglet (`visibilitychange`), et au besoin sur un
  intervalle d'au moins 60 s tant que l'onglet est visible ; un bouton « Rafraîchir » fait le
  même appel. Les Server Components relisent leurs données, l'état client reste.

## Sécurité

- En-têtes à coût nul : `X-Content-Type-Options: nosniff`, `Referrer-Policy`, et les 4 directives
  CSP sans nonce (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`) ; nonce ou hash : le guide content-security-policy de la doc. Vitrine →
  CSP statique ; app à données personnelles → nonce, en assumant le rendu dynamique.
- Derrière un reverse-proxy qui transmet le host public (`x-forwarded-host`), rien à déclarer ;
  `experimental.serverActions.allowedOrigins` seulement s'il envoie son propre host, avec le
  host public (https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions, vu sur next 16).

## UI et styles

- Tailwind CSS-first : un `@import`, la config dans `@theme`. ⚠️ Un fichier de config JS n'est
  plus auto-détecté : sans directive `@config` explicite, il est ignoré et les tokens
  disparaissent (https://tailwindcss.com/docs/upgrade-guide, vu sur tailwindcss 4).
- shadcn : la primitive se fige à l'init, pas de migration de primitive sur un projet vivant ;
  `lib/utils.ts` (`cn()`) reste où l'outil l'écrit.
- shadcn n'a pas de commande de mise à jour : `add <composant> --diff`, puis `--overwrite`, git en
  filet, pas d'outil maison (https://ui.shadcn.com/docs/cli, vu sur shadcn 4).
- Un jeton maison du thème (`text-row`) se déclare aussi à `cn` (`createCn` de `cn/config`, dans
  `lib/utils.ts`) : sinon `cn` le prend pour une couleur et le jette face à
  `text-muted-foreground` (https://www.npmjs.com/package/cn § Custom themes, vu sur cn 0.5).

## Sur Workers (vinext)

- Cloudflare vit dans un `lib/` (`profils/next.md` § Squelette) ; `wrangler.jsonc`,
  `vite.config.ts`, `worker/index.ts` et `public/_headers` restent hors de `src/`.
- `cacheComponents` n'y est géré qu'en partie : `npx vinext check`, sinon couper l'option.
- `error.tsx` : « Réessayer » appelle `reset`, pas `retry`.
- `loading.tsx` jamais sur une page prérendue : sa coquille est rendue à chaque préchargement.
- Images : le binding Cloudflare Images remplace Sharp (compteur de variantes par compte, aucun
  cache, `formats` jamais lu, `public/_headers` obligatoire). En dev, vinext sert l'image
  d'origine : une image se juge sur le Worker déployé ; une URL `/_next/image` appelée en direct
  est refusée. (Tout ce §, vu sur vinext 1.)

## Tests

- Alias `server-only` / `client-only` vers un module vide dans la config de test.

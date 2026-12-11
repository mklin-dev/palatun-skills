# Le profil api — une API maison (Hono + tRPC)

Les règles de `packages/api/src` (§ Erreurs et journal : de chaque paquet du serveur), en plus de
`socle.md`. Créer l'API ou toucher à son socle (imports, schémas Zod, `trpc.ts`, auth, journal,
jobs, fichiers, tests de structure, générateur) : `references/api-socle.md`. `APIn:2023` :
le risque n de l'OWASP, https://api-security.owasp.org/editions/2023/en/0x11-t10/.

## Squelette

```text
packages/api/src/
├── index.ts  root.ts  workers.ts   exports, appRouter (une clé par feature), jobs
├── trpc/                           trpc.ts (contexte, bases), l'aide des tests
├── lib/<sujet>/                    observability/, storage/, mail/, jobs/
└── features/<feature>/             même nom que la feature de l'app
    ├── <feature>.router.ts         l'assemblage seul
    ├── <action>.ts                 une action : input, base, handler
    ├── <feature>.data.ts           le SQL des actions
    ├── <ressource>/                une sous-feature de l'app : actions, .data.ts, tests
    └── lib/                        Zod partagé, formes, logique pure
```

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un fichier hors de cet arbre est refusé ; deux niveaux au plus sous une feature | un fichier par procédure, le SQL à part : https://github.com/documenso/documenso/tree/main/packages/trpc/server | lint `conventions-ts/arbre` |
| Une feature n'importe pas une autre ; `lib/` et `trpc/` n'importent aucune feature | le chemin d'une requête ne dépend d'aucune feature | lint `import/no-restricted-paths` |
| La clé suit le chemin : `members/set-role.ts` → `team.members.setRole`, seul export `teamMembersSetRole` ; le verbe seul, le dossier dit la ressource ; un nom nu est une action | la clé lue dans Sentry ou le journal donne le fichier | test `root.test.ts` |
| Une feature naît par `pnpm new:feature`, une procédure par `pnpm new:procedure`, jamais à la main | ils écrivent la forme que tiennent le lint, knip et les tests de structure, routeur et registre compris : `references/api-socle.md` § Le générateur | relecture |
| Une feature neuve suit la feature de référence de l'`AGENTS.md` du projet, complète ; une règle du projet qui change la corrige dans la même PR | https://www.thoughtworks.com/radar/techniques/anchoring-coding-agents-to-a-reference-application | relecture |

## Procédures

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `@trpc/server` en valeur dans `trpc/trpc.ts` seulement (une action y prend sa base et `TRPCError`) ; une procédure naît dans son fichier d'action, jamais dans un `.data.ts`, un `.jobs.ts` ni un `lib/` | une procédure bâtie hors des bases échappe à l'auth | lint `conventions-ts/trpc`, `conventions-ts/bases` |
| Le handler tient en un appel à son `.data.ts`, sans bloc ni requête sur `ctx.db` ; une règle qui exige du code vit dans le `.data.ts` ou en base | le SQL d'une action se lit et se teste en un endroit | lint `conventions-ts/handler` |
| L'identité vient de `ctx.actor`, jamais d'un input (`userId`, `organizationId`) ; le handler passe `ctx.db`, `ctx.actor`, `input` dans cet ordre, le `.data.ts` les reçoit ainsi, `tx` seul dans une transaction | API1:2023 : un ID envoyé par le client ouvre l'objet d'un autre ; sans `actor`, plus de filtre par propriétaire | relecture |
| La base dit qui passe : `protectedProcedure` (une session), `orgProcedure` (l'appartenance, relue en base) pour tout objet d'une org ; une procédure sans session entre dans la liste `PUBLIC` du test | API5:2023 : une fonction ouverte à qui n'y a pas droit | test `root.test.ts` ; le choix de la base : relecture |
| Un droit = une base de permission empilée sur `orgProcedure` ; jamais l'égalité d'un rôle ni un `if` sur le rôle dans un handler ; un accès hors org (admin plateforme) : sa base à part et une ligne d'audit par geste | API5:2023 ; `role === 'admin'` refuse l'`owner` et un `admin,member` ; un `if` oublié ouvre toutes les orgs | relecture ; le test des droits |
| Un objet que l'app modifie porte ses `capabilities` (`canUpdate`…), calculées par les fonctions qui gardent l'écriture, et le parent celles d'un objet créé ; l'app les lit | recalculé ailleurs, un droit diverge : https://docs.github.com/en/graphql/reference/interfaces (`viewerCan*`) · https://developers.google.com/workspace/drive/api/reference/rest/v3/files | relecture |
| `query` lit, `mutation` écrit ; `list`, `byId`, `create`, `update`, `delete`, puis un verbe métier ; une autre lecture se nomme par ce qu'elle rend ; jamais `get`, `fetch` ni `all` | l'app devine une clé sans ouvrir le routeur | test `root.test.ts` |
| Une procédure n'en appelle jamais une autre ; la logique commune devient une fonction | `createCaller` rejoue contexte, middlewares et validation : https://trpc.io/docs/server/server-side-calls | relecture |
| Des changements additifs seulement : un champ d'input nouveau est optionnel, une procédure qui change de forme devient une nouvelle procédure ; un retrait attend que la version minimale exigée dépasse la dernière qui s'en sert | une version des stores reste installée, et aucun type ne la voit | relecture |
| Une procédure se teste par `createCaller`, contexte construit à la main, sur une vraie base | https://trpc.io/docs/server/server-side-calls | relecture |

## Accès aux données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `drizzle-orm` et `pg` s'importent dans un `*.data.ts` seulement | une requête vit là où ses tests la trouvent | lint `conventions-ts/acces` |
| Chaque requête filtre par son propriétaire (`actor.userId` ; `actor.orgId` avec des organisations), `byId` compris ; hors de sa portée, `NOT_FOUND`, jamais `FORBIDDEN` ; par entité, deux tests d'isolation : l'objet d'un autre propriétaire rend `NOT_FOUND` en lecture comme en écriture, la liste de A ne contient pas l'objet de B | API1:2023 ; `FORBIDDEN` confirme que l'objet existe | relecture ; ces tests |
| Un `select` liste ses colonnes (constante ou schéma Zod) et l'input d'un `update` ses champs (`.pick()`), qui s'écrivent seuls ; en camelCase (`references/base.md`) ; jamais `db.select()` nu, le schéma entier, ni une ligne entière renvoyée telle que l'app l'a lue | API3:2023 : une colonne en trop part, `role`, `status` ou `ownerId` passent ; une ligne lue en cache efface l'écriture d'un autre appareil, vécu en 91074bbc | relecture |
| Chaque chaîne et chaque tableau d'un input porte `.max()`, un `limit` compris | API4:2023 : une entrée sans borne | relecture |
| Une liste sans fin se pagine par curseur (`cursor`, `limit` → `{ items, nextCursor }`), triée `createdAt` puis `id` ; une liste bornée rend tout, triée | un `offset` saute ou répète une ligne quand la liste bouge : https://trpc.io/docs/client/tanstack-react-query/usage | relecture |
| Un `create` porte l'`id` généré par l'app (`z.uuid()`) : `onConflictDoNothing`, puis relecture filtrée par propriétaire | rejoué après une coupure, il retombe sur la même ligne : https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/ | relecture |
| Avec des organisations, une action sensible (membres, rôles, invitations, suppressions, exports) écrit dans sa transaction, dans son `.data.ts`, une ligne d'audit en ID : qui, quoi, quel objet, quand, quelle org | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html | relecture |
| Une règle vit à un endroit : la base tient l'intégrité (FK, `UNIQUE`, `CHECK`, transition d'état atomique ; un trigger métier, l'exception, sa raison écrite), l'API les droits, le déroulé, les messages, l'app rien qui décide | https://martinfowler.com/articles/dblogic.html | relecture |
| Une règle métier en SQL reste en base ; le `.data.ts` traduit son refus, lu sur `err.cause` : `P0001` → `UNPROCESSABLE_CONTENT` avec le message, `23505` → `CONFLICT`, `23503` par contrainte (`NOT_FOUND`, `CONFLICT`), `23514`, `22003`, `22008`, `22021`, `22P05` → `BAD_REQUEST`, le reste relevé (`22P02` : notre SQL), jamais au texte | sinon tRPC en fait un 500 (drizzle-orm 0.45 et 1) ; un `CHECK` sous une borne Zod est un filet | relecture |
| Un `fetch` sortant porte son délai, `signal: AbortSignal.timeout()` | API10:2023 : un tiers lent tient la requête sans fin | lint `conventions-ts/delai` |
| Un appel sortant (S3, mail, push, tiers) : hors transaction, un délai, SDK compris, aucune redirection suivie ; sa réponse suit `socle.md` § Entrées et dates | API10:2023 : un tiers lent ou compromis | relecture |

## Erreurs et journal

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un refus a son code et un message pour l'utilisateur, dans la langue de l'UI : `CONFLICT` pour un doublon, `UNPROCESSABLE_CONTENT` pour un refus métier, `TOO_MANY_REQUESTS` pour un plafond, `NOT_FOUND` hors de portée, `SERVICE_UNAVAILABLE` et `Retry-After` pour une file pleine ; le reste est un bug, 500 | l'app classe l'erreur par son statut et affiche le message tel quel : https://trpc.io/docs/server/error-handling ; un 4xx est définitif pour son classifieur (`profils/expo.md`) | relecture |
| `console` et `@sentry/*` restent dans `lib/observability/` | une seule capture par erreur, un seul nettoyage des valeurs sensibles | lint `conventions-ts/journal` |
| Dans une feature, une erreur se lève ; `reportError` : `references/api-socle.md` § Observabilité (ses seuls appelants) | une erreur rapportée deux fois, ou avalée, fausse le journal | relecture |
| Une valeur levée est une `Error` ; un `return` de promesse dans un `try` est attendu ; ni `catch` vide, ni `catch` qui relève seul, ni `.catch` qui ignore l'erreur ; une `Error` levée dans un `catch` garde sa cause | une erreur éteinte ou sans pile ne laisse aucune trace : https://arxiv.org/abs/2604.09409 | lint `@typescript-eslint/only-throw-error`, `@typescript-eslint/prefer-promise-reject-errors`, `@typescript-eslint/return-await`, `conventions-ts/catch` |
| Une `TRPCError` levée dans un `catch` garde sa cause ; ni `.catch(noop)`, ni `.then(ok, () => {})`, ni paramètre d'erreur jamais lu | le lint ne les voit pas | relecture |

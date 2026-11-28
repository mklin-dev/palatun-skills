# Le profil api — une API maison (Hono + tRPC)

Les règles de `packages/api/src` (§ Erreurs et journal : de chaque paquet du serveur), en plus de
celles de `socle.md`, lues de la même façon. Créer l'API ou toucher à son socle (stack,
`trpc.ts`, organisations, auth, serveur, journal, jobs, fichiers, tests de structure) :
`references/api-socle.md`, lu à ce moment-là. Ces fichiers sont ceux du paquet
`@palatun/conventions-ts`. `APIn:2023` : le risque n de l'OWASP,
https://api-security.owasp.org/editions/2023/en/0x11-t10/.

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
| Un fichier hors de cet arbre est refusé ; deux niveaux au plus sous une feature | un fichier par procédure, le SQL à part : https://github.com/documenso/documenso/tree/main/packages/trpc/server | lint `boundaries/no-unknown-files` |
| Une feature n'importe pas une autre ; `lib/` et `trpc/` n'importent aucune feature | le chemin d'une requête ne dépend d'aucune feature | lint `import/no-restricted-paths` |
| Un import est relatif et porte son extension `.ts`, sans alias `@/` | Node exécute le TypeScript tel quel : sans extension, l'API ne démarre pas (https://nodejs.org/api/typescript.html) | relecture |
| La clé suit le chemin : `members/set-role.ts` → `team.members.setRole`, seul export `teamMembersSetRole` ; le verbe seul, le dossier dit la ressource ; un nom nu est une action, ni `index.ts` ni alias | la clé lue dans Sentry ou le journal donne le fichier | test `root.test.ts` |
| Un schéma Zod reste dans son fichier d'action ; lu aussi par l'app, il vit dans `packages/validators`, qui n'importe jamais `packages/db` | sinon l'app embarque la base | relecture |
| Une nouvelle feature copie la feature de référence que nomme l'`AGENTS.md` du projet, complète (routeur, actions, `.data.ts`, tests) ; une règle du projet qui change la corrige dans la même PR | https://www.thoughtworks.com/radar/techniques/anchoring-coding-agents-to-a-reference-application | relecture |

## Procédures

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `@trpc/server` en valeur dans `trpc/trpc.ts` seulement : une action y prend sa base et `TRPCError` ; un type reste libre | une procédure bâtie hors des bases échappe à l'auth | lint `conventions-ts/trpc` |
| Une procédure naît dans son fichier d'action, jamais dans un `.data.ts`, un `.jobs.ts` ni un `lib/` | réexportée, elle passerait le test de l'arbre hors de la forme du handler | lint `conventions-ts/bases` |
| Le handler tient en un appel à son `.data.ts`, sans bloc ni requête sur `ctx.db` ; une règle qui exige du code vit dans le `.data.ts` ou en base | le SQL d'une action se lit et se teste en un endroit | lint `conventions-ts/handler` |
| Cet appel passe `ctx.db`, `ctx.actor`, puis `input` ; le `.data.ts` les reçoit dans cet ordre, `tx` seul dans une transaction | sans `actor`, plus de filtre par propriétaire, et le lint ne le voit pas | relecture |
| La base dit qui passe : `protectedProcedure` (une session), `orgProcedure` (l'appartenance, relue en base) pour tout objet d'une org ; une procédure sans session entre dans la liste `PUBLIC` du test | API5:2023 : une fonction ouverte à qui n'y a pas droit | test `root.test.ts` ; le choix de la base : relecture |
| Dans une org, un droit = une base de permission empilée sur `orgProcedure` ; jamais l'égalité d'un rôle, jamais un `if` sur le rôle dans un handler | API5:2023 ; `role === 'admin'` refuse l'`owner` et un `admin,member` | relecture ; le test des droits |
| Un accès hors org (admin plateforme) : sa base de procédure à part, jamais un `if` dans une autre, et une ligne d'audit par geste | API5:2023 ; un `if` oublié ouvre toutes les orgs | relecture |
| L'identité vient de `ctx.actor`, jamais d'un input (`userId`, `organizationId`) | API1:2023 : un ID envoyé par le client ouvre l'objet d'un autre | relecture |
| `query` lit, `mutation` écrit ; `list`, `byId`, `create`, `update`, `delete`, puis un verbe métier ; une autre lecture se nomme par ce qu'elle rend ; jamais `get`, `fetch` ni `all` | l'app devine une clé sans ouvrir le routeur | test `root.test.ts` |
| Une procédure n'en appelle jamais une autre ; la logique commune devient une fonction | `createCaller` rejoue contexte, middlewares et validation : https://trpc.io/docs/server/server-side-calls | relecture |

## Accès aux données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `drizzle-orm` et `pg` s'importent dans un `*.data.ts` seulement | une requête vit là où ses tests la trouvent | lint `conventions-ts/acces` |
| Chaque requête filtre par son propriétaire (`actor.userId` ; `actor.orgId` avec des organisations), `byId` compris ; hors de sa portée, `NOT_FOUND`, jamais `FORBIDDEN` | API1:2023 ; `FORBIDDEN` confirme que l'objet existe | relecture ; deux tests d'isolation par entité |
| Les colonnes rendues sont nommées (une constante, ou un schéma Zod de ligne) ; jamais `db.select()` nu | API3:2023 : une colonne lue en trop part dans la réponse | relecture |
| Chaque chaîne et chaque tableau d'un input porte `.max()`, un `limit` compris | API4:2023 : une entrée sans borne | relecture |
| L'input d'un `update` liste ses champs (`.pick()`), jamais le schéma entier | API3:2023 : sinon `role`, `status` ou `ownerId` passent | relecture |
| Une liste sans fin se pagine par curseur (`cursor`, `limit` → `{ items, nextCursor }`), triée sur `createdAt` puis `id` ; bornée par nature, elle rend tout, triée | un `offset` saute ou répète une ligne quand la liste bouge : https://trpc.io/docs/client/tanstack-react-query/usage | relecture |
| Un `create` porte l'`id` généré par l'app (`z.uuid()`) : `onConflictDoNothing`, puis relecture filtrée par propriétaire | rejoué après une coupure, il retombe sur la même ligne : https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/ | relecture |
| Avec des organisations, une action sensible (membres, rôles, invitations, suppressions, exports) écrit sa ligne d'audit (qui, quoi, sur quel objet, quand, dans quelle org), en ID, dans son `.data.ts` et sa transaction | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html | relecture |
| Une règle métier en SQL reste en base ; le `.data.ts` traduit son refus, lu sur `err.cause` : `P0001` → `UNPROCESSABLE_CONTENT` avec le message, `23505` → `CONFLICT`, le reste relevé | sinon tRPC en fait un 500, un bug pour l'app (vu sur drizzle-orm 0.45 et 1) | relecture |
| Une panne lève, jamais un objet `{ failed: true }` | une query le garderait en cache comme un succès : https://tanstack.com/query/v5/docs/framework/react/guides/query-functions | relecture |
| Un appel sortant (S3, mail, push, tiers) : hors transaction, `AbortSignal.timeout()`, aucune redirection suivie, sa réponse lue par `safeParse`, jamais typée par `as` | API10:2023 : un tiers lent ou compromis | relecture |

## Erreurs et journal

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un refus a son code : `NOT_FOUND` hors de portée, `CONFLICT` pour un doublon, `UNPROCESSABLE_CONTENT` pour un refus métier, `TOO_MANY_REQUESTS` pour un plafond ; le reste est un bug, 500 | l'app classe l'erreur par son statut : https://trpc.io/docs/server/error-handling | relecture |
| Le message d'une `TRPCError` est écrit pour l'utilisateur, dans la langue de l'UI | il part tel quel à l'app (même source) | relecture |
| `console` et `@sentry/*` restent dans `lib/observability/` | une seule capture par erreur, un seul nettoyage des valeurs sensibles | lint `conventions-ts/journal` |
| Dans une feature, une erreur se lève ; `reportError` n'y sert qu'à un handler de job, qui relève ensuite, et à un `catch` qui avale pour continuer | ses autres appelants : `references/api-socle.md` § Observabilité | relecture |
| Une valeur levée est une `Error` ; un `return` de promesse dans un `try` est attendu ; ni `catch` vide, ni `catch` qui relève seul, ni `.catch` qui ignore l'erreur ; une `Error` levée dans un `catch` garde sa cause | une erreur éteinte ou sans pile ne laisse aucune trace : https://arxiv.org/abs/2604.09409 | lint `conventions-ts/erreurs`, `conventions-ts/catch` |
| Une `TRPCError` levée dans un `catch` garde sa cause ; ni `.catch(noop)`, ni `.then(ok, () => {})`, ni paramètre d'erreur jamais lu | le lint ne les voit pas | relecture |
| Un `eslint-disable` nomme sa règle et porte sa raison ; inutile, il rougit | une directive muette cache la règle qu'elle coupe | lint `conventions-ts/directives` |

## Versions de l'app et tests

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Des changements additifs seulement : un champ d'input nouveau est optionnel, une procédure qui change de forme devient une nouvelle procédure ; un retrait attend que la version minimale exigée dépasse la dernière qui s'en sert | une version des stores reste installée, et aucun type ne la voit | relecture |
| Une procédure se teste par `createCaller`, contexte construit à la main, sur une vraie base ; par entité, deux tests d'isolation : l'objet d'un autre propriétaire rend `NOT_FOUND` en lecture comme en écriture, la liste de A ne contient pas l'objet de B | https://trpc.io/docs/server/server-side-calls ; API1:2023 | relecture |

`root.test.ts` tient la clé, le vocabulaire et l'accès sans session (`references/api-socle.md`
§ Tests de structure) ; un job, avant d'en écrire un : `references/api-socle.md` § Jobs.

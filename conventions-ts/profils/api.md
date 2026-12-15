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
| Un fichier hors de cet arbre est refusé | un fichier par procédure, le SQL à part | lint `conventions-ts/arbre` |
| Une feature n'importe pas une autre ; `lib/` et `trpc/` n'importent aucune feature | le chemin d'une requête ne dépend d'aucune feature | lint `import/no-restricted-paths` |
| Une action se nomme par son verbe seul, le dossier dit la ressource : `members/set-role.ts` → `team.members.setRole` | la clé lue dans Sentry ou le journal donne le fichier | relecture |
| Une feature naît par `pnpm new:feature`, une procédure par `pnpm new:procedure`, jamais à la main | ils écrivent la forme que tiennent le lint, knip et les tests de structure, routeur et registre compris : `references/api-socle.md` § Le générateur | relecture |
| Une feature neuve suit la feature de référence de l'`AGENTS.md` du projet, complète ; une règle du projet qui change la corrige dans la même PR | https://www.thoughtworks.com/radar/techniques/anchoring-coding-agents-to-a-reference-application | relecture |

## Procédures

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `@trpc/server` en valeur dans `trpc/trpc.ts` seulement ; une procédure naît dans son fichier d'action | une procédure bâtie hors des bases échappe à l'auth | lint `conventions-ts/trpc`, `conventions-ts/bases` |
| Le handler tient en un appel à son `.data.ts` | le SQL d'une action se lit et se teste en un endroit | lint `conventions-ts/handler` |
| L'identité vient de `ctx.actor`, jamais d'un input (`userId`, `organizationId`) | API1:2023 : un ID envoyé par le client ouvre l'objet d'un autre | relecture |
| La base dit qui passe : `protectedProcedure` (une session), `orgProcedure` (l'appartenance, relue en base) pour tout objet d'une org | API5:2023 : une fonction ouverte à qui n'y a pas droit | relecture |
| Un droit = une base de permission empilée sur `orgProcedure` ; jamais l'égalité d'un rôle | API5:2023 ; les rôles se cumulent (`references/api-socle.md` § Organisations) | relecture ; le test des droits |
| Un objet que l'app modifie porte ses `capabilities` (`canUpdate`…), calculées par les fonctions qui gardent l'écriture, et le parent celles d'un objet créé | recalculé ailleurs, un droit diverge : https://docs.github.com/en/graphql/reference/interfaces (`viewerCan*`) · https://developers.google.com/workspace/drive/api/reference/rest/v3/files | relecture |
| Une lecture autre que `list` et `byId` se nomme par ce qu'elle rend | l'app devine une clé sans ouvrir le routeur | relecture |
| Une procédure dont la sortie change devient une nouvelle procédure | une version des stores reste installée, et aucun type ne la voit | relecture |

## Accès aux données

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| `drizzle-orm` et `pg` s'importent dans un `*.data.ts` seulement | une requête vit là où ses tests la trouvent | lint `conventions-ts/acces` |
| Chaque requête filtre par son propriétaire (`actor.userId` ; `actor.orgId` avec des organisations), `byId` compris ; hors de sa portée, `NOT_FOUND`, jamais `FORBIDDEN` ; les tests d'isolation tournent sur une vraie base : l'objet de B rend `NOT_FOUND` à A en lecture comme en écriture, et manque à sa liste | API1:2023 ; `FORBIDDEN` confirme que l'objet existe | relecture ; ces tests |
| Un `select` liste ses colonnes (constante ou schéma Zod) et l'input d'un `update` ses champs (`.pick()`), qui s'écrivent seuls ; jamais `db.select()` nu, le schéma entier, ni une ligne entière renvoyée telle que l'app l'a lue | API3:2023 : une colonne en trop part, `role`, `status` ou `ownerId` passent ; une ligne lue en cache efface l'écriture d'un autre appareil, vécu en 91074bbc | relecture |
| Une procédure se teste par `createCaller`, contexte construit à la main, sur une vraie base | une base simulée ne voit ni contrainte ni filtre de propriétaire : https://trpc.io/docs/server/server-side-calls | relecture |
| Chaque chaîne et chaque tableau d'un input porte `.max()`, un `limit` compris | API4:2023 : une entrée sans borne | relecture |
| Une liste sans fin se pagine par curseur (`cursor`, `limit` → `{ items, nextCursor }`), triée `createdAt` puis `id` (des lignes d'une même transaction partagent `now()`) ; une liste bornée rend tout, triée | un `offset` saute ou répète une ligne quand la liste bouge | relecture |
| Un `create` porte l'`id` généré par l'app (`z.uuid()`) : `onConflictDoNothing`, puis relecture filtrée par propriétaire | rejoué après une coupure, il retombe sur la même ligne : https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/ | relecture |
| Avec des organisations, une action sensible (membres, rôles, invitations, suppressions, exports) écrit dans sa transaction, dans son `.data.ts`, une ligne d'audit en ID : qui, quoi, quel objet, quand, quelle org | https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html | relecture |
| L'API tient les droits, le déroulé, les messages ; l'app rien qui décide | une règle vit à un endroit : https://martinfowler.com/articles/dblogic.html | relecture |
| Une règle métier en SQL reste en base ; le `.data.ts` traduit son refus (`references/base.md`, la table des refus) | sinon tRPC en fait un 500 ; un `CHECK` sous une borne Zod est un filet | relecture |
| Un `fetch` sortant porte son délai, `signal: AbortSignal.timeout()` | API10:2023 : un tiers lent tient la requête sans fin | lint `conventions-ts/delai` |
| Un appel sortant (S3, mail, push, tiers) : hors transaction, un délai, SDK compris, aucune redirection suivie | API10:2023 : un tiers lent ou compromis | relecture |

## Erreurs et journal

| Règle | Pourquoi | Verrou |
| --- | --- | --- |
| Un refus a son code et un message pour l'utilisateur, dans la langue de l'UI ; un refus métier : `UNPROCESSABLE_CONTENT` | l'app affiche le message tel quel ; un 4xx est définitif pour son classifieur (`references/expo-socle.md` § Le client de query et le classifieur) | relecture |
| `console` et `@sentry/*` restent dans `lib/observability/` | une seule capture par erreur, un seul nettoyage des valeurs sensibles | lint `conventions-ts/journal` |
| Ni `catch` vide, ni `catch` qui relève seul, ni `.catch` qui ignore l'erreur | une erreur éteinte ne laisse aucune trace : https://arxiv.org/abs/2604.09409 | lint `conventions-ts/catch` |
| Une `TRPCError` levée dans un `catch` garde sa cause ; ni `.then(ok, () => {})` | le lint ne les voit pas | relecture |

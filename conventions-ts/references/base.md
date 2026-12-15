# La base — Postgres + Drizzle

> Lu à la création d'un projet et avant de toucher à la connexion, au schéma, aux migrations ou
> aux fichiers, sur renvoi de `profils/next.md` et de `references/api-socle.md`. Le quotidien d'une requête :
> `profils/next.md` § Données, `profils/api.md` § Accès aux données.

- Connexion selon l'hébergement :
  - **Workers** : Hyperdrive + `pg`, un client par requête (workerd réserve l'I/O au contexte
    d'une requête) ; Hyperdrive reçoit la chaîne directe de
    Neon (pooling décoché), rôle dédié, binding par `import { env } from 'cloudflare:workers'`.
    ⚠️ Hyperdrive cache les SELECT 60 s : `wrangler hyperdrive update <id> --caching-disabled`,
    sauf choix écrit. Ni Postgres.js avec Drizzle, ni le driver serverless de Neon.
  - **VPS (Node)** : un Pool TCP au niveau module (sur l'URL poolée seulement si la base reste
    sur Neon), `max` explicite, `pool.on('error')` obligatoire
    (sinon crash du process), garde `globalThis` sous `next dev` seulement (son rechargement
    réévalue le module dans le même process ; `node --watch` relance le sien). Base sur le VPS
    plutôt que Neon : chaque requête paierait l'aller-retour.
- `drizzle-kit` et les scripts prennent l'URL directe ; `.env` chargé explicitement hors Next.
- Auth : Better Auth en lib, adapter Drizzle, tables dans la base du projet (un `pg_dump`
  l'emporte). **Pas l'auth gérée par Neon**, même GA en UE : ni plugins, ni
  hooks, ni options, et elle lie l'app à Neon ; ne pas la re-proposer. Sur Workers, le hachage de
  Better Auth peut dépasser les 10 ms de CPU de l'offre gratuite (déduction) → Workers Paid.
- Fichiers : R2, bucket en juridiction `eu` (choisie à la création), privé, lu par URL signée.
  Le chemin est le bornage, dérivé de la session, jamais du formulaire ; le type se lit dans les
  octets, jamais dans le type déclaré (un SVG annoncé PNG est un XSS stocké) ; la colonne stocke
  le chemin.
- Migrations : depuis le schéma Drizzle, jamais un `pull` ; `push` en local seulement ;
  partagé → `generate` + `migrate`, SQL commité, `db:migrate` appelé ; fonction, trigger,
  extension, droit : `generate --custom`.
- Une migration reste compatible avec l'API d'avant, qui sert encore pendant qu'elle passe (ses
  `insert` et `select` nomment la colonne : 42703, ou 23502 pour un `NOT NULL` sans défaut) : une
  colonne s'ajoute nullable ou avec un défaut ; elle se retire en deux livraisons, l'API qui ne la
  nomme plus (schéma Drizzle compris), puis le `DROP` ; si une procédure gardée pour une app
  installée la lit, après la version minimale. Elle se joue en une étape à part,
  avant l'API, avec `lock_timeout` sur sa connexion : une migration qui attend un verrou bloque
  derrière elle les requêtes sur la table.
- Rôles : le propriétaire joue les migrations ; l'app, un rôle sans superuser, `BYPASSRLS`,
  propriété ni `CREATE` (`ALTER DEFAULT PRIVILEGES FOR ROLE <propriétaire>` : sans `FOR ROLE`, ils
  ne valent que pour ce que crée le rôle qui les pose) ; pg-boss, propriétaire de son schéma.
- Schéma : PK `uuid` générée en base, `uuidv7()` dès Postgres 18 (celle d'un `create` rejouable
  vient de l'app : `profils/api.md` § Accès aux données), timestamps avec timezone (un curseur
  `createdAt` garde leur microseconde, en texte : un `Date` la coupe et saute des lignes),
  `onDelete: restrict` (`cascade` pour une donnée possédée : les lignes d'un devis ; `set null`
  pour une référence d'auteur ; une entité métier s'archive, `archivedAt`), avec des organisations une colonne de tenant sur chaque table
  métier et l'unicité préfixée par elle, FK indexées. Une contrainte unique sur une colonne nullable n'empêche rien (deux NULL passent).
- Idempotence : la contrainte unique en base garantit le non-doublon ;
  `insert().onConflictDoNothing({ target }).returning()` puis relire si vide. Dans une
  transaction, seulement l'objet de transaction.
- **La table des refus** : le `.data.ts` traduit le refus de la base, lu sur `err.cause`, jamais
  au texte (vu sur drizzle-orm 0.45 et 1) : `P0001` → `UNPROCESSABLE_CONTENT` avec le message,
  `23505` → `CONFLICT`, `23503` par contrainte (`NOT_FOUND`, `CONFLICT`), `23514`, `22003`,
  `22008`, `22021`, `22P05` → `BAD_REQUEST`, le reste relevé (`22P02` : notre SQL).
- Pas de RLS : seul le serveur touche la base, les droits vivent dans l'API. Data API
  inutilisée → la couper.
- Lectures : le builder de Drizzle (`select`, `db.query`), qui rend la forme du schéma en
  camelCase, typée ; `sql` brut seulement pour appeler une fonction de la base ou ce que Drizzle
  n'exprime pas, sa ligne parsée par un schéma Zod en camelCase ; jamais une ligne SQL rendue
  telle quelle (`to_jsonb`, snake_case) : l'app lirait deux formes
  (https://orm.drizzle.team/docs/select).
- Derrière un pooler en mode transaction, pas de prepared statements (panne en prod seulement).

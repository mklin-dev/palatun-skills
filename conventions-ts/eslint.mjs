// Le lint commun de conventions-ts : ce qui est identique dans chaque projet (setup.md § ESLint).
// Publié dans le paquet @palatun/conventions-ts, installé par chaque dépôt, jamais retouché dans
// un dépôt ; ce qui est propre au projet (TanStack Query, réglage du typed linting, bouton hors de
// next) reste dans son eslint.config, après conventions().
//
// `import`, `@typescript-eslint` et `react` viennent du preset (eslint-config-next ou
// eslint-config-expo), résolveur des alias `@/` compris ; l'arbre et les noms, des deux plugins du
// paquet, posés pour une app (`expo`, `next`, `api`), comme le verrou 3 ; en `api` les verrous de
// tRPC (profils/api.md § Procédures) et le délai d'un `fetch`, en `next` le design
// (`@shadcn/lint`, `ferme` ou `libre`), le bouton, `<select>`, `<textarea>` et `server-only` d'un
// `.data.ts`, `emailAndPassword` (motDePasse()), en `next` et `expo` la lib headless hors des
// primitives (headless()), en `expo` les couleurs du thème, ce qui refait une primitive (ui()), ce
// qui la restyle (restyle()) et les pièges de TanStack
// Query (requetes()). Le code serveur ajoute comportement() : le
// journal, Sentry, le `catch`, la connexion sans mot de passe.
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const charger = createRequire(import.meta.url);

let plugin;
/**
 * Les règles natives, sous des noms à nous : en config plate, deux blocs qui posent la même règle
 * ne fusionnent pas (archi.md § Règle d'import et verrou), et les projets posent déjà
 * `no-restricted-imports` (et sa version `@typescript-eslint`) pour leur verrou 3,
 * `no-restricted-syntax` pour leurs formes : sous l'un de ces noms, le dernier bloc effacerait
 * l'autre, lint vert. Un seul objet : deux objets déclarés sous le même nom de plugin font échouer
 * ESLint.
 */
function local() {
  if (plugin) return plugin;
  const natives = charger('eslint/use-at-your-own-risk').builtinRules;
  const directives = charger('@eslint-community/eslint-plugin-eslint-comments').rules;
  plugin = {
    meta: { name: 'conventions-ts' },
    rules: {
      'no-restricted-imports': natives.get('no-restricted-imports'),
      acces: natives.get('no-restricted-imports'),
      console: natives.get('no-restricted-globals'),
      sentry: natives.get('no-restricted-imports'),
      catch: natives.get('no-restricted-syntax'),
      trpc: natives.get('no-restricted-syntax'),
      handler: natives.get('no-restricted-syntax'),
      bases: natives.get('no-restricted-imports'),
      delai: natives.get('no-restricted-syntax'),
      'mot-de-passe': natives.get('no-restricted-syntax'),
      couleurs: natives.get('no-restricted-syntax'),
      tokens: natives.get('no-restricted-syntax'),
      dates: natives.get('no-restricted-syntax'),
      requetes: natives.get('no-restricted-syntax'),
      'server-only': natives.get('no-restricted-syntax'),
      formulaires: natives.get('no-restricted-imports'),
      headless: natives.get('no-restricted-imports'),
      primitives: primitivesRegle(directives['no-restricted-disable']),
      'require-description': directives['require-description'],
      'no-unlimited-disable': directives['no-unlimited-disable'],
      arbre: arbreRegle(),
    },
  };
  return plugin;
}

/**
 * `boundaries/no-unknown-files`, son message remplacé : le sien (« File does not match any file
 * pattern… ») ne dit ni l'arbre ni quoi faire, et ne se règle pas. Le message vient de l'option.
 */
function arbreRegle() {
  const origine = charger('eslint-plugin-boundaries').rules['no-unknown-files'];
  return {
    meta: {
      ...origine.meta,
      schema: [{ type: 'object', properties: { message: { type: 'string' } } }],
    },
    create(context) {
      const message = context.options[0]?.message;
      const relaye = Object.create(context, {
        options: { value: [] },
        report: { value: (d) => context.report(message ? { node: d.node, message } : d) },
      });
      return origine.create(relaye);
    },
  };
}

/**
 * `no-restricted-disable` d'eslint-comments, sous notre message, rapporté à la colonne -1 comme
 * ses autres règles : posé sur la directive, son rapport serait tu par la directive elle-même
 * (`eslint-disable react/forbid-elements, conventions-ts/primitives`).
 */
function primitivesRegle(origine) {
  return {
    meta: {
      ...origine.meta,
      schema: [
        {
          type: 'object',
          properties: { regles: { type: 'array', items: { type: 'string' } }, message: { type: 'string' } },
          required: ['regles', 'message'],
        },
      ],
    },
    create(context) {
      const { regles, message } = context.options[0];
      const relaye = Object.create(context, {
        options: { value: regles },
        report: {
          value: (d) =>
            context.report({ loc: { start: { line: d.loc.start.line, column: -1 }, end: d.loc.end }, message }),
        },
      });
      return origine.create(relaye);
    },
  };
}

// Chaque message renvoie à la ligne du registre qui porte sa règle (SKILL.md § Le registre), par
// son chemin dans le paquet installé : `tests/registre.test.mjs` lit le renvoi.
const PAQUET = '@palatun/conventions-ts';
const ref = (fichier, section) => `${PAQUET}/${fichier} § ${section}`;
const ORGANISATION = ref('socle.md', 'Organisation');
const SQUELETTE = (type) => (type === 'lib' ? ORGANISATION : ref(`profils/${type}.md`, 'Squelette'));
const PROCEDURES = ref('profils/api.md', 'Procédures');
const ERREURS = ref('profils/api.md', 'Erreurs et journal');
const PARTAGE = ['components', 'hooks', 'stores', 'utils', 'lib'];
const EXT = '{ts,tsx,js,jsx,mjs,cjs}';
// Ce qu'une feature range sous elle (archi.md § Squelette).
const DEDANS = '{components,hooks,lib}';
const TYPES = ['expo', 'next', 'api', 'lib'];

const parent = (type) => ({
  regex: '^\\.\\.(/|$)',
  message: `hors du dossier courant, importer par @/ (${SQUELETTE(type)})`,
});
const CLOUDFLARE = {
  // `cloudflare:test`, le banc de Vitest sur workerd, reste libre : un test l'importe partout.
  regex: '^(cloudflare:(?!test$)|@opennextjs/cloudflare(/|$))',
  message: `Cloudflare s'importe dans un lib/, que le reste appelle (${SQUELETTE('next')})`,
};

// Verrou 3 : ce qui parle à la base ou à l'API, et les seuls fichiers qui le peuvent (depuis
// src/). Les paquets nus, et pour le proxy son alias ; la connexion (`@/lib/db`) se passe en
// paramètre, donc s'importe partout.
const base = (ou, renvoi) => ({
  // `drizzle-orm/zod` tire un schéma d'une table sans toucher la base.
  regex: '^(drizzle-orm(?!/zod(/|$))|pg)(/|$)',
  message: `la base (drizzle-orm, pg) seulement dans un .data.ts${ou} : déplacer la requête là, l'appeler d'ici (${renvoi})`,
});
const ACCES = {
  next: {
    patterns: [base(' ou lib/db/', SQUELETTE('next'))],
    permis: [`**/*.data.${EXT}`, 'lib/db/**'],
  },
  api: {
    patterns: [base('', ref('profils/api.md', 'Accès aux données'))],
    permis: [`**/*.data.${EXT}`],
  },
  expo: {
    patterns: [
      {
        regex: '^(@trpc/client|@trpc/tanstack-react-query|@/lib/trpc)(/|$)',
        message: `le proxy tRPC seulement dans un .queries.ts ou lib/ : un écran prend des queryOptions (${SQUELETTE('expo')})`,
      },
    ],
    permis: [`**/*.queries.${EXT}`, 'lib/**'],
  },
};

// Les fichiers de convention de Next dans app/ (doc Next 16, § File-system conventions).
const NEXT_APP =
  '{page,layout,loading,error,global-error,global-not-found,not-found,forbidden,unauthorized,' +
  'template,default,route,opengraph-image,twitter-image,icon,apple-icon,sitemap,robots,manifest}';

/**
 * L'arbre d'un type, en motifs depuis src/ (archi.md § Squelette, profils/api.md § Squelette) : un
 * fichier qu'aucun motif ne couvre est refusé. `utils/`, là où il reste, entre par `allow` : sa
 * présence sur le disque ne prouve rien, le premier fichier qu'on y pose le crée.
 */
function arbre(type) {
  const partage = '{components,hooks,stores,lib}/**';
  // __tests__/ : les tests co-localisés (socle.md § Tests et dépendances).
  const dedans = '{components,hooks,lib,__tests__}/**';
  if (type === 'expo') {
    return [partage, 'app/**', 'features/*/*', `features/*/${dedans}`];
  }
  if (type === 'next') {
    // Une feature `layout` : la mise en page monte dans components/layout/. `!(layout)` seul
    // refuserait aussi `layouts/` (picomatch n'ancre la négation qu'en fin de motif).
    const feature = 'features/{!(layout),layout?*}';
    return [
      partage,
      `app/**/${NEXT_APP}.${EXT}`,
      'app/**/_*/**',
      '{instrumentation,instrumentation-client,proxy}.ts',
      'sentry.*.config.ts',
      `${feature}/*`,
      `${feature}/${dedans}`,
    ];
  }
  // api : deux niveaux au plus sous une feature, la ressource et ses fichiers.
  return [
    '{index,root,workers}.ts',
    '*.test.ts',
    '{trpc,lib}/**',
    'features/*/*',
    'features/*/*/*',
    'features/*/lib/**',
  ];
}

/**
 * @param {{ dir: string, src?: string, type: 'expo' | 'next' | 'api' | 'lib', allow?: string[], design?: 'ferme' | 'libre' }} options
 *   dir : le dossier de l'eslint.config qui appelle conventions() (import.meta.dirname, ou
 *   __dirname en CommonJS), qui porte `src/` et son tsconfig. Une config partagée par plusieurs
 *   apps le reçoit de chacune : process.cwd() change selon qui lance ESLint (éditeur, hook).
 *   src : le dossier qui porte app/, features/ et le partagé ; `.` pour un projet resté à la
 *   racine (archi.md § Squelette).
 *   type : obligatoire. Une app (`expo`, `next`, `api`) : son arbre en liste blanche, ses noms en
 *   kebab-case, `../` refusé, et le verrou 3 (la base dans les `*.data.ts`, le proxy tRPC dans les
 *   `*.queries.ts` : ACCES) ; `lib` (un paquet partagé, un outil) : le socle seul, sans arbre.
 *   allow : les chemins propres au projet, depuis src/ (un dossier ou un motif), chacun avec sa
 *   raison dans la doc du projet.
 *   design (next) : `ferme`, le défaut, un logiciel aux seules primitives ; `libre`, un site à
 *   direction faite main : valeurs arbitraires, classes maison et styles inline permis (DESIGNS).
 */
export function conventions({ dir, src = 'src', type, allow = [], design: choix } = {}) {
  if (type === undefined) {
    throw new Error(
      "conventions-ts : type requis : conventions({ dir, type: 'expo' }) pour une app Expo, " +
        "'next', 'api', ou 'lib' pour un paquet sans arbre (le socle seul).",
    );
  }
  if (!TYPES.includes(type)) {
    throw new Error(`conventions-ts : type ${type} inconnu (expo, next, api ou lib).`);
  }
  if (choix !== undefined && type !== 'next') {
    throw new Error(`conventions-ts : design ne vaut qu'en next (type ${type}).`);
  }
  if (choix !== undefined && !Object.hasOwn(DESIGNS, choix)) {
    throw new Error(`conventions-ts : design ${choix} inconnu (ferme ou libre).`);
  }
  const app = type !== 'lib';
  if (allow.length && !app) {
    throw new Error("conventions-ts : allow complète l'arbre d'une app ; lib n'a pas d'arbre.");
  }
  // À la racine, `app/` témoigne du bon dossier : `.` existerait partout, même pour un mauvais dir.
  const temoin = src === '.' ? 'app' : src;
  if (!dir || !existsSync(path.join(dir, temoin))) {
    throw new Error(
      `conventions-ts : ${dir}/${temoin} introuvable. dir = le dossier de l'eslint.config qui ` +
        "appelle conventions() : import.meta.dirname, ou __dirname en CommonJS ; src: '.' pour " +
        'un projet sans src/.',
    );
  }
  const sous = (d) => (src === '.' ? `./${d}` : `./${src}/${d}`);
  const racine = path.join(dir, src, 'features');
  const features = existsSync(racine)
    ? readdirSync(racine, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];

  // Le sens unique ne vise que les dossiers présents : un verrou sur un dossier absent ne tire
  // jamais et reste vert ; un dossier créé plus tard entre seul au prochain lint.
  const presents = (dossiers) =>
    dossiers.filter((d) => existsSync(path.join(dir, src, d))).map(sous);
  const sens = (target, from, message) =>
    target.length && from.length ? [{ target, from, message }] : [];

  const verrou = SQUELETTE(type);
  const zones = [
    // Verrou 1 : une zone par feature, générée depuis le disque.
    ...features.map((f) => ({
      target: sous(`features/${f}`),
      from: sous('features'),
      except: [`./${f}`],
      message: `une feature n'importe pas une autre : monter ce qu'elles partagent dans components/, hooks/ ou lib/ (${verrou})`,
    })),
    // Verrou 2 : le sens unique.
    ...sens(
      presents(PARTAGE),
      presents(['features', 'app']),
      `le partagé n'importe ni features/ ni app/ : passer la valeur en paramètre, ou monter le code importé dans le partagé (${verrou})`,
    ),
    ...sens(
      presents(['lib']),
      presents(['components', 'hooks', 'stores']),
      `lib/ n'importe que lib/, utils/ et des paquets : déplacer ce code hors de lib/, ou passer la valeur en paramètre (${verrou})`,
    ),
    ...sens(
      presents(['features']),
      presents(['app']),
      `une feature n'importe jamais app/ : monter le code importé dans le partagé (${verrou})`,
    ),
    // Une route prend le point d'entrée d'une feature ou d'un de ses sous-domaines, jamais ce
    // qu'elle range dedans. Des motifs : la règle exige alors que tout `from` en soit un.
    ...sens(
      presents(['app']),
      presents(['features']).flatMap((f) => [`${f}/*/${DEDANS}/**`, `${f}/*/*/${DEDANS}/**`]),
      `une route prend d'une feature son point d'entrée, un fichier à sa racine, pas ses components/, hooks/ ni lib/ : l'exporter depuis ce fichier (${verrou})`,
    ),
    // api : le chemin d'une requête ne dépend d'aucune feature.
    ...(type === 'api'
      ? sens(
          presents(['trpc']),
          presents(['features']),
          `src/trpc/ n'importe aucune feature : le socle sert toutes les features, le code commun monte dans src/lib/ (${verrou})`,
        )
      : []),
  ];
  // À la racine, les seuls dossiers de l'app : ni les scripts ni les configs.
  const sources = src === '.' ? `{app,features,${PARTAGE.join(',')}}` : src;
  const fichiers = `${sources}/**/*.${EXT}`;

  return [
    {
      name: 'conventions-ts/verrous',
      files: [fichiers],
      // Aucune zone (un projet neuf, sans aucun des dossiers) : la règle refuse une liste vide.
      rules: zones.length
        ? { 'import/no-restricted-paths': ['error', { basePath: dir, zones }] }
        : {},
    },
    ...(app ? structure({ dir, src, type, allow, fichiers, design: choix ?? 'ferme' }) : []),
    strict(dir),
    // Après strict, qui coupe `no-deprecated` pour les autres types.
    ...(type === 'expo' ? [obsolete()] : []),
    {
      name: 'conventions-ts/promesses-et-types',
      files: ['**/*.{ts,tsx}'],
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: dir } },
      rules: {
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': [
          'error',
          { checksVoidReturn: { attributes: false } },
        ],
        // `typeof import('…')` reste permis : c'est la forme des mocks Vitest et Jest.
        '@typescript-eslint/consistent-type-imports': ['error', { disallowTypeAnnotations: false }],
      },
    },
    {
      name: 'conventions-ts/jsx',
      files: ['**/*.{jsx,tsx}'],
      rules: { 'react/no-unescaped-entities': 'off' },
    },
    {
      // Une directive qui ne sert plus : le défaut d'ESLint (`reportUnusedDisableDirectives`) et
      // `--max-warnings 0` la refusent déjà.
      name: 'conventions-ts/directives',
      files: [fichiers],
      plugins: { 'conventions-ts': local() },
      rules: {
        // La raison d'une paire disable/enable va sur le disable.
        'conventions-ts/require-description': [
          'error',
          { ignore: ['eslint-enable', 'eslint-env', 'exported', 'global', 'globals'] },
        ],
        'conventions-ts/no-unlimited-disable': 'error',
      },
    },
  ];
}

/**
 * Coupées du preset : plus de 20 erreurs dans un de nos dépôts, mesuré le 2026-11-26 sur leur
 * `main` ; la valeur : le plus d'erreurs dans un dépôt.
 */
const COUPEES = {
  'no-confusing-void-expression': 651,
  'restrict-template-expressions': 372,
  'require-await': 180,
  'no-unnecessary-condition': 98,
  'no-unsafe-assignment': 78,
  'no-non-null-assertion': 70,
  'no-unnecessary-type-assertion': 69,
  'no-deprecated': 35,
};

/**
 * Le preset `strict-type-checked` de typescript-eslint, ses règles seules (setup.md § ESLint). De
 * son bloc `eslint-recommended`, ce qu'il allume (`prefer-const`…) : ses coupures retireraient
 * `no-unreachable`, que pose le preset Expo, et le preset du projet coupe déjà ce que TS vérifie.
 * Le plugin qui les exécute est celui du preset : une seule version de typescript-eslint par
 * dépôt (setup.md § ESLint), sinon une règle qu'il n'a pas encore fait planter ESLint.
 */
function strict(dir) {
  const { configs } = charger('typescript-eslint');
  const bloc = (nom) =>
    configs.strictTypeChecked.find((c) => c.name === `typescript-eslint/${nom}`)?.rules;
  const recommande = bloc('eslint-recommended');
  const regles = bloc('strict-type-checked');
  if (!recommande || !regles)
    throw new Error('conventions-ts : typescript-eslint a renommé les blocs de strictTypeChecked');
  const allumees = Object.entries(recommande).filter(([, v]) => v !== 'off');
  const rules = { ...Object.fromEntries(allumees), ...regles };
  for (const r of Object.keys(COUPEES)) rules[`@typescript-eslint/${r}`] = 'off';
  // Une chaîne, un objet ou un `any` levé (une réponse JSON) perd sa pile ; un `unknown` se relève
  // tel quel : l'erreur attrapée, ou celle qu'un traducteur ne traduit pas.
  rules['@typescript-eslint/only-throw-error'] = ['error', { allowThrowingAny: false }];
  return {
    name: 'conventions-ts/strict',
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: dir } },
    rules,
  };
}

/** Les blocs d'un type : l'arbre, les noms, les imports (archi.md § Règle d'import et verrou). */
function structure({ dir, src, type, allow, fichiers, design: choix }) {
  const checkFile = charger('eslint-plugin-check-file');
  const S = src === '.' ? '' : `${src}/`;
  const propres = allow.flatMap((a) => {
    const p = a.replace(/\/+$/, '');
    return [p, `${p}/**`];
  });
  // Les déclarations de types (`*.d.ts`) à la racine de src/, dans tous les types.
  const motifs = [...arbre(type), '*.d.ts', ...propres];
  // api : pas de `../` refusé. Un paquet qui exporte ses sources n'a pas d'alias `@/` : le client
  // qui importe ses types le résoudrait chez lui (vu sur TypeScript 6).
  const imports = { expo: [parent(type)], next: [parent(type), CLOUDFLARE], api: [] }[type];
  return [
    {
      // Un fichier hors de l'arbre est refusé, par la règle de boundaries sous notre message.
      name: 'conventions-ts/arbre',
      files: [fichiers],
      plugins: { 'conventions-ts': local() },
      settings: {
        'boundaries/root-path': dir,
        'boundaries/files': motifs.map((m) => ({ category: 'arbre', pattern: `${S}${m}` })),
      },
      rules: {
        'conventions-ts/arbre': [
          'error',
          {
            message: `ce fichier sort de l'arbre d'une app ${type} : le ranger dans un dossier que l'arbre prévoit, ou ouvrir le sien par allow (eslint.config), sa raison dans l'AGENTS.md (${SQUELETTE(type)})`,
          },
        ],
      },
    },
    {
      // check-file lit les chemins depuis le dossier courant : des motifs en `**/`, le bloc
      // borne la portée. app/ suit les noms imposés par le routeur.
      name: 'conventions-ts/noms',
      files: [fichiers],
      ignores: [`${S}app/**`],
      plugins: { 'check-file': checkFile },
      rules: {
        'check-file/filename-naming-convention': [
          'error',
          { [`**/*.${EXT}`]: 'KEBAB_CASE' },
          {
            ignoreMiddleExtensions: true,
            errorMessage: `{{ target }} : renommer en kebab-case, drone-card.tsx (${ORGANISATION})`,
          },
        ],
        'check-file/folder-naming-convention': [
          'error',
          { '**/': 'KEBAB_CASE' },
          {
            ignoreWords: ['__tests__'],
            errorMessage: `{{ target }}/ : renommer en kebab-case, drone-card/ (${ORGANISATION})`,
          },
        ],
      },
    },
    {
      // Le point d'entrée d'une route, en PascalCase (archi.md § Où je mets ce fichier), à la
      // racine d'une feature ou d'un de ses sous-domaines.
      name: 'conventions-ts/noms-point-d-entree',
      files: [`${S}features/**/*{Screen,Template}.tsx`],
      plugins: { 'check-file': checkFile },
      rules: {
        'check-file/filename-naming-convention': [
          'error',
          { '**/*.tsx': 'PASCAL_CASE' },
          {
            errorMessage: `{{ target }} : le point d'entrée se nomme en PascalCase, MissionScreen.tsx (${ORGANISATION})`,
          },
        ],
      },
    },
    ...(imports.length
      ? [
          {
            name: 'conventions-ts/imports',
            files: [fichiers],
            plugins: { 'conventions-ts': local() },
            rules: { 'conventions-ts/no-restricted-imports': ['error', { patterns: imports }] },
          },
        ]
      : []),
    {
      // Sous son nom à lui : le bloc des imports (`../`, Cloudflare) ne l'efface pas, ni le
      // verrou 3 qu'un projet garderait. Les tests simulent ou lisent la base.
      name: 'conventions-ts/acces',
      files: [fichiers],
      ignores: [
        ...ACCES[type].permis.map((p) => `${S}${p}`),
        `**/*.test.${EXT}`,
        '**/__tests__/**',
      ],
      plugins: { 'conventions-ts': local() },
      rules: { 'conventions-ts/acces': ['error', { patterns: ACCES[type].patterns }] },
    },
    ...(type === 'api' ? [...trpc({ S, fichiers }), delai(fichiers)] : []),
    ...(type === 'next'
      ? [
          ...design(S, choix, fichiers),
          serveur(fichiers),
          headless(S, fichiers, type),
          motDePasse(fichiers, ref('profils/next.md', 'Actions')),
        ]
      : []),
    ...(type === 'expo'
      ? [couleurs(fichiers), ...ui(S, fichiers), ...restyle(S), requetes(fichiers), headless(S, fichiers, type)]
      : []),
    // Dans un lib/, Cloudflare est permis : le bloc répète le reste des motifs.
    ...(type === 'next'
      ? [
          {
            name: 'conventions-ts/imports-lib',
            files: [[fichiers, '**/lib/**']],
            plugins: { 'conventions-ts': local() },
            rules: {
              'conventions-ts/no-restricted-imports': ['error', { patterns: [parent(type)] }],
            },
          },
        ]
      : []),
  ];
}

// `@trpc/server` importé ou réexporté en valeur ; `import type` reste libre, `@trpc/server/http`
// aussi. Un fichier hors du parseur de TypeScript n'a pas d'`importKind` : tout y est valeur.
const TRPC_VALEUR =
  ":matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression)[source.value='@trpc/server']:not([importKind='type'], [exportKind='type'])";
const APPEL = '({ ctx, input }) => fn(ctx.db, ctx.actor, input)';
const HANDLER_FORMES = [
  {
    // L'argument de `.query()` ou `.mutation()` : une flèche au corps d'un appel, rien d'autre.
    selector:
      "CallExpression[callee.property.name=/^(query|mutation)$/] > :not(ArrowFunctionExpression[body.type='CallExpression']).arguments",
    message: `un handler est une flèche qui rend l'appel de son .data.ts, ${APPEL} : déplacer le bloc et ses règles dans le .data.ts (${PROCEDURES})`,
  },
  {
    // `ctx.db.select()`, `ctx['db'].execute()` : la connexion se passe au `.data.ts`, sans plus.
    selector:
      "MemberExpression[object.type='MemberExpression'][object.object.name='ctx']:matches([object.property.name='db'], [object.property.value='db'])",
    message: `ctx.db se passe au .data.ts sans être interrogé ici : déplacer la requête dans le .data.ts, ${APPEL} (${PROCEDURES})`,
  },
  {
    // `({ ctx: { db } }) => db.select()` : le même accès, déstructuré.
    selector: "ObjectPattern > Property:matches([key.name='db'], [key.value='db'])",
    message: `{ db } déstructuré : garder ctx entier et passer ctx.db au .data.ts, ${APPEL} (${PROCEDURES})`,
  },
];

/**
 * Les verrous de tRPC (profils/api.md § Procédures) ; `trpc/` sans feature est une zone de
 * conventions(). Des règles natives sous des noms à nous, comme local() l'explique.
 */
function trpc({ S, fichiers }) {
  const plugins = { 'conventions-ts': local() };
  return [
    {
      name: 'conventions-ts/trpc',
      files: [fichiers],
      ignores: [`${S}trpc/trpc.ts`],
      plugins,
      rules: {
        'conventions-ts/trpc': [
          'error',
          {
            selector: TRPC_VALEUR,
            message: `@trpc/server en valeur seulement dans src/trpc/trpc.ts : importer la procédure de base et TRPCError de là ; un type, par import type (${PROCEDURES})`,
          },
        ],
      },
    },
    {
      // Chaque fichier d'action : tout fichier d'une feature hors du SQL, des tests, des jobs et
      // de lib/ ; le routeur en est, il n'assemble que des actions.
      name: 'conventions-ts/handler',
      files: [`${S}features/**/*.${EXT}`],
      ignores: [`${S}**/*.{data,jobs,test}.${EXT}`, `${S}features/*/lib/**`],
      plugins,
      rules: {
        'conventions-ts/handler': ['error', ...HANDLER_FORMES],
      },
    },
    {
      // Une procédure née ailleurs, puis réexportée par son fichier d'action, passerait le test de
      // l'arbre hors de la forme du handler. `TRPCError` et le type `Actor` restent libres.
      name: 'conventions-ts/bases',
      files: [`${S}**/*.{data,jobs}.${EXT}`, `${S}**/lib/**`],
      plugins,
      rules: {
        'conventions-ts/bases': [
          'error',
          {
            patterns: [
              {
                group: ['**/trpc/trpc', '**/trpc/trpc.*'],
                importNamePattern: '^(\\w+Procedure|createTRPCRouter)$',
                message: `une procédure naît dans son fichier d'action, jamais dans un .data.ts, un .jobs.ts ni un lib/ : la déclarer dans le fichier de sa clé, qui appelle ce code (${PROCEDURES})`,
              },
            ],
          },
        ],
      },
    },
  ];
}

const SANS_TESTS = [`**/*.test.${EXT}`, '**/__tests__/**'];

/** api : un `fetch` sans `signal` dans ses options attend un tiers lent sans fin (API10:2023). */
function delai(fichiers) {
  return {
    name: 'conventions-ts/delai',
    files: [fichiers],
    ignores: SANS_TESTS,
    plugins: { 'conventions-ts': local() },
    rules: {
      // Sans options, ou des options écrites sur place sans `signal` ; celles d'un helper
      // (`fetch(url, outbound(5000))`) ou d'une variable restent à la relecture.
      'conventions-ts/delai': [
        'error',
        ...[
          "CallExpression[callee.name='fetch'][arguments.length<2]",
          "CallExpression[callee.name='fetch'][arguments.1.type='ObjectExpression']:not(:has(Property[key.name='signal']))",
        ].map((selector) => ({
          selector,
          message: `un appel sortant porte son délai : fetch(url, { signal: AbortSignal.timeout(10_000) }), ou le helper du projet qui le pose (${ref('profils/api.md', 'Accès aux données')})`,
        })),
      ],
    },
  };
}

/**
 * @shadcn/lint déclaré pour tout fichier, sans règle : un bloc du projet règle une règle `shadcn/*`
 * (un `contract` de no-restyle) sur ses propres `files` sans redéclarer le plugin, ce qui ferait
 * échouer ESLint dès que sa copie diffère de celle du paquet.
 */
const SHADCN = () => ({ name: 'conventions-ts/shadcn', plugins: { shadcn: charger('@shadcn/lint').plugin } });

const UI_NEXT = ref('profils/next.md', 'UI et tests');
/**
 * Les règles de @shadcn/lint qu'un design `libre` (un site à direction faite main) laisse libres :
 * ses classes maison, ses valeurs arbitraires, ses styles inline. Couleurs hors tokens, classes
 * dynamiques et restyle d'une primitive restent refusés dans les deux.
 */
const DESIGNS = {
  ferme: [],
  libre: ['shadcn/no-unknown-classes', 'shadcn/no-arbitrary-values', 'shadcn/no-inline-styles'],
};
/**
 * next : le design de Tailwind 4 tenu par @shadcn/lint (les tokens du CSS du projet, ses
 * primitives), selon `choix` (DESIGNS) ; une primitive de components/ui/ se restyle, le reste les
 * compose, et un `<button>`, `<select>` ou `<textarea>` brut ne vit que dans components/ui/
 * (react/forbid-elements). `<input>` reste libre : la règle ne lit pas `type="hidden"`.
 */
function design(S, choix, fichiers) {
  const libres = DESIGNS[choix];
  return [
    SHADCN(),
    {
      name: 'conventions-ts/design',
      files: [`${S}{app,features,components}/**/*.tsx`],
      settings: {
        shadcn: { note: `Lire le DESIGN.md du projet : ses primitives, les tokens de son CSS (${UI_NEXT})` },
      },
      rules: Object.fromEntries(
        Object.entries({
          'shadcn/no-raw-colors': 'error',
          // Un gabarit de grille est propre à son écran : Tailwind n'en a pas d'échelle.
          'shadcn/no-arbitrary-values': ['error', { allow: ['grid-cols-*', 'grid-rows-*'] }],
          'shadcn/no-unknown-classes': 'error',
          'shadcn/no-inline-styles': 'error',
          'shadcn/require-static-classes': 'error',
          'shadcn/no-restyle': ['error', { allow: ['layout'] }],
        }).filter(([regle]) => !libres.includes(regle)),
      ),
    },
    {
      name: 'conventions-ts/design-primitives',
      files: [`${S}components/ui/**/*.tsx`],
      // Les primitives restent telles que shadcn les livre, valeurs arbitraires comprises.
      rules: { 'shadcn/no-restyle': 'off', 'shadcn/no-arbitrary-values': 'off' },
    },
    {
      // Un bouton refait hors des primitives : le plugin `react` vient du preset (eslint-config-next).
      // Un projet qui pose la même règle après conventions() la remplace, son message compris.
      name: 'conventions-ts/bouton',
      // Les fichiers de l'app seuls (`fichiers`), même à la racine : ni e-mails ni scripts.
      files: [[fichiers, '**/*.{jsx,tsx}']],
      ignores: [...SANS_TESTS, `${S}components/ui/**`],
      rules: {
        'react/forbid-elements': [
          'error',
          {
            forbid: [
              {
                element: 'button',
                message: `un bouton passe par la primitive de components/ui/ que nomme le DESIGN.md du projet : la variante qui manque s'y ajoute ; un contrôle qui n'est pas un bouton (interrupteur, carte pressable) : eslint-disable-next-line et sa raison (${UI_NEXT})`,
              },
              ...['select', 'textarea'].map((element) => ({
                element,
                message: `un <${element}> passe par la primitive de components/ui/ que nomme le DESIGN.md du projet : celle qui manque s'y ajoute (${UI_NEXT})`,
              })),
            ],
          },
        ],
      },
    },
  ];
}

/**
 * next : un `.data.ts` lit la base ou un secret ; son premier nœud, `import 'server-only'`, fait
 * échouer le build qui l'importerait côté client. Un commentaire d'en-tête passe (hors de l'AST).
 */
function serveur(fichiers) {
  return {
    name: 'conventions-ts/server-only',
    files: [[fichiers, '**/*.data.{ts,tsx}']],
    ignores: SANS_TESTS,
    plugins: { 'conventions-ts': local() },
    rules: {
      'conventions-ts/server-only': [
        'error',
        {
          selector: "Program > :first-child:not(ImportDeclaration[source.value='server-only'])",
          message: `un .data.ts commence par import 'server-only' : sans lui, la base ou un secret partiraient dans le bundle client (${ref('profils/next.md', 'Données')})`,
        },
      ],
    },
  };
}

const UI_EXPO = ref('profils/expo.md', 'UI, tests et secrets');

/**
 * next, expo : la lib headless du registre (Base UI ou Radix sous shadcn, rn-primitives sous
 * react-native-reusables) ne s'importe que dans components/ui/ : une feature qui l'importe refait
 * un dialog ou un menu à côté de la primitive. Seul `PortalHost` de rn-primitives se monte hors
 * des primitives, au layout racine.
 */
const HEADLESS = {
  next: { regex: '^(@base-ui/react|@radix-ui/[^/]+|radix-ui)(/|$)', ref: UI_NEXT },
  expo: { regex: '^@rn-primitives/(?!portal(/|$))', portail: true, ref: UI_EXPO },
};
function headless(S, fichiers, type) {
  const { regex, portail, ref: renvoi } = HEADLESS[type];
  const message = `la lib headless ne s'importe que dans components/ui/ : la primitive qui manque s'y ajoute, celle qui existe s'y étend (${renvoi})`;
  return {
    name: 'conventions-ts/headless',
    files: [fichiers],
    ignores: [...SANS_TESTS, `${S}components/ui/**`],
    plugins: { 'conventions-ts': local() },
    rules: {
      'conventions-ts/headless': [
        'error',
        {
          patterns: [
            { regex, message },
            ...(portail ? [{ group: ['@rn-primitives/portal'], allowImportNames: ['PortalHost'], message }] : []),
          ],
        },
      ],
    },
  };
}
const DONNEES_EXPO = ref('profils/expo.md', 'Données');
/** Les préfixes d'une classe de couleur de Tailwind. */
const PREFIXES =
  '(bg|text|border|ring|fill|stroke|shadow|placeholder|tint|from|via|to|divide|outline|decoration)';
const PALETTE =
  `/\\b${PREFIXES}-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]/`;
/** expo : une couleur vient du thème (NativeWind sur Tailwind 3 : sa palette reste ouverte). */
function couleurs(fichiers) {
  const exception = `une exception que le DESIGN.md du projet nomme : eslint-disable-next-line et sa raison (${UI_EXPO})`;
  return {
    name: 'conventions-ts/couleurs',
    files: [fichiers],
    ignores: SANS_TESTS,
    plugins: { 'conventions-ts': local() },
    rules: {
      'conventions-ts/couleurs': [
        'error',
        ...['Literal[value=PALETTE]', 'TemplateElement[value.raw=PALETTE]'].map((forme) => ({
          selector: forme.replace('PALETTE', PALETTE),
          message: `une couleur du thème (bg-card, text-muted-foreground…), jamais la palette de Tailwind ; ${exception}`,
        })),
        ...[
          'Literal[value=/^(#[0-9a-fA-F]{3,8}$|(rgb|hsl)a?\\()/]',
          // Une valeur arbitraire de Tailwind : `bg-[#1e293b]`, `text-[rgb(0,0,0)]`.
          'Literal[value=/-\\[(#|(rgb|hsl)a?\\()/]',
          'TemplateElement[value.raw=/(rgb|hsl)a?\\(|-\\[#/]',
        ].map((selector) => ({
          selector,
          message: `une couleur du thème : une classe, ou le hook du thème pour une prop (tintColor, SVG), jamais un code en dur ; ${exception}`,
        })),
      ],
    },
  };
}

// esquery n'admet pas de `/` dans une regex : `\x2F` le remplace. Une ombre reste noire ;
// `text-sm/6` est une hauteur de ligne ; `/[` n'est une opacité que devant un nombre.
const TON_EN_DUR = `/\\b(?!shadow-black|text-(xs|sm|base|lg|\\d*xl)\\x2F)${PREFIXES}(-[xytrbsel]|-offset)?-((white|black)\\b|[a-z][a-z0-9-]*\\x2F(\\d|\\[[\\d.]))/`;

/**
 * expo : ce qui empêche une feature de refaire une primitive ou un formateur, chaque verrou à côté
 * de ce qu'il protège : les tons et l'opacité dans components/ui/, `Controller` dans le champ de
 * formulaire, les dates dans le module que le projet libère par un bloc de son eslint.config.
 */
function ui(S, fichiers) {
  const primitive = `${S}components/ui/**`;
  return [
    {
      name: 'conventions-ts/tokens',
      files: [fichiers],
      ignores: [...SANS_TESTS, primitive],
      plugins: { 'conventions-ts': local() },
      rules: {
        'conventions-ts/tokens': [
          'error',
          ...[
            'Literal[value=TON]',
            'TemplateElement[value.raw=TON]',
            // Un nom de couleur seul, en prop : `color="white"`, `stopColor="black"`.
            "Literal[value=/^(white|black)$/]",
          ].map((forme) => ({
            selector: forme.replace('TON', TON_EN_DUR),
            message: `un token du thème (text-primary-foreground, bg-accent), jamais white, black ni une opacité sur un token hors de components/ui/ : un ton qui manque devient un token ou une variante de la primitive (${UI_EXPO})`,
          })),
        ],
      },
    },
    {
      name: 'conventions-ts/dates',
      files: [fichiers],
      ignores: SANS_TESTS,
      plugins: { 'conventions-ts': local() },
      rules: {
        'conventions-ts/dates': [
          'error',
          ...[
            'CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]',
            ":matches(NewExpression, CallExpression)[callee.object.name='Intl'][callee.property.name='DateTimeFormat']",
            "Property[key.name='timeZone']",
            // Le fuseau de l'appareil : le jour ou l'heure d'ailleurs (`setDay` n'existe pas).
            'CallExpression[callee.property.name=/^((get|set)(FullYear|Month|Date|Hours)|getDay)$/]',
          ].map((selector) => ({
            selector,
            message: `une date s'affiche et se calcule par le module de dates du projet, qui tient le fuseau du métier ; un nombre, par Intl.NumberFormat ; le module se libère par un bloc de l'eslint.config (${UI_EXPO})`,
          })),
        ],
      },
    },
    {
      name: 'conventions-ts/formulaires',
      files: [fichiers],
      ignores: [...SANS_TESTS, primitive],
      plugins: { 'conventions-ts': local() },
      rules: {
        'conventions-ts/formulaires': [
          'error',
          {
            paths: [
              {
                name: 'react-hook-form',
                importNames: ['Controller', 'useController'],
                message: `un champ passe par la primitive de formulaire de components/ui/ (libellé, ref, erreur), jamais un Controller à la main (${UI_EXPO})`,
              },
            ],
          },
        ],
      },
    },
    {
      // Une feature compose les primitives : couper le verrou du projet qui les impose, non.
      name: 'conventions-ts/primitives',
      files: [`${S}features/**/*.${EXT}`],
      plugins: { 'conventions-ts': local() },
      rules: {
        'conventions-ts/primitives': [
          'error',
          {
            regles: ['react/forbid-elements', 'shadcn/no-restyle', 'conventions-ts/headless', 'conventions-ts/primitives'],
            message: `une feature compose les primitives : la variante ou la primitive qui manque se crée dans components/ui/, jamais un eslint-disable de react/forbid-elements, shadcn/no-restyle ni conventions-ts/headless (${UI_EXPO})`,
          },
        ],
      },
    },
  ];
}

/**
 * expo : une feature ne restyle pas une primitive de components/ui/, seulement sa place (la mise en
 * page). Le seul `no-restyle` de @shadcn/lint : il classe les classes par sa propre grammaire, sans
 * lire le Tailwind 3 de NativeWind, qui ferait rougir ses autres règles.
 */
function restyle(S) {
  return [
    SHADCN(),
    {
      name: 'conventions-ts/restyle',
      files: [`${S}{app,features,components}/**/*.tsx`],
      ignores: [...SANS_TESTS, `${S}components/ui/**`],
      settings: {
        shadcn: { note: `une variante de la primitive, ou une nouvelle, dans components/ui/ (${UI_EXPO})` },
      },
      rules: { 'shadcn/no-restyle': ['error', { allow: ['layout'] }] },
    },
  ];
}

/**
 * expo : deux pièges de TanStack Query, sous leur forme écrite sur place. Échappent, et restent à la
 * relecture (profils/expo.md § Données) : une fonction passée en `onSuccess`, un `await mutateAsync`
 * suivi d'une invalidation, un booléen intermédiaire passé à `refreshing`.
 */
function requetes(fichiers) {
  return {
    name: 'conventions-ts/requetes',
    files: [fichiers],
    ignores: SANS_TESTS,
    plugins: { 'conventions-ts': local() },
    rules: {
      'conventions-ts/requetes': [
        'error',
        {
          selector: "JSXAttribute[name.name='refreshing'] Identifier[name=/^is(Refetching|Fetching)$/]",
          message: `un pull-to-refresh tourne sur son geste (un état local), jamais sur isRefetching ni isFetching : un fetch de fond ferait tourner le spinner (${DONNEES_EXPO})`,
        },
        {
          selector:
            "Property[key.name='onSuccess'] CallExpression[callee.property.name=/^(invalidateQueries|refetchQueries)$/]",
          message: `une invalidation va en onSettled de useMutation, jamais en onSuccess (un refus laisse le cache périmé) ni dans les options de mutate(), perdues au démontage (${DONNEES_EXPO})`,
        },
      ],
    },
  };
}

/** expo : une API dépréciée refusée (coupée pour les autres types : COUPEES). */
function obsolete() {
  return {
    name: 'conventions-ts/obsolete',
    // Le typed linting vient de strict, posé avant pour les mêmes fichiers.
    files: ['**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-deprecated': 'error' },
  };
}

const OBSERVABILITE = 'lib/observability';
const JOURNAL = `le journal et Sentry passent par src/${OBSERVABILITE}/ : importer son logger, ou y ajouter la fonction qui manque (${ERREURS})`;
// Un `.catch` qui ne lit pas l'erreur (`() => undefined`, `() => ''`) ou ne fait rien
// (`(e) => {}`) : la promesse rejetée s'éteint sans trace. Échappent au sélecteur, et restent à la
// relecture : `.catch(noop)`, `.then(ok, () => {})`, un paramètre lu nulle part.
const CATCH_MUET =
  "CallExpression[callee.property.name='catch'] > :function:matches([params.length=0], [body.type='BlockStatement'][body.body.length=0])";

/**
 * Les règles de comportement du code serveur (profils/api.md § Erreurs et journal), après
 * conventions() dans le lint de chaque paquet du serveur : le journal et Sentry par le seul
 * `lib/observability/` du paquet, une `Error` levée dans un bloc `catch` garde sa cause, ni `catch`
 * vide ni `.catch` qui ignore l'erreur. Une valeur levée qui n'est pas une `Error` : `strict`. Et la
 * connexion sans mot de passe (motDePasse()) : la config de Better Auth vit dans son paquet
 * (`packages/auth`), hors du type `api`.
 * @param {{ dir: string, src?: string }} options comme conventions().
 */
export function comportement({ dir, src = 'src' } = {}) {
  if (!dir || !existsSync(path.join(dir, src))) {
    throw new Error(`conventions-ts : ${dir}/${src} introuvable (dir : comme conventions()).`);
  }
  const plugins = { 'conventions-ts': local() };
  const fichiers = `${src}/**/*.${EXT}`;
  return [
    {
      name: 'conventions-ts/journal',
      files: [fichiers],
      ignores: [`${src}/${OBSERVABILITE}/**`],
      plugins,
      rules: {
        // `checkGlobalObject` : `globalThis.console` aussi, que `no-console` laisse passer.
        'conventions-ts/console': [
          'error',
          { globals: [{ name: 'console', message: JOURNAL }], checkGlobalObject: true },
        ],
        'conventions-ts/sentry': [
          'error',
          { patterns: [{ group: ['@sentry/*'], message: JOURNAL }] },
        ],
      },
    },
    {
      name: 'conventions-ts/catch',
      files: [fichiers],
      plugins,
      rules: {
        // Une `Error` native levée dans un bloc `catch` garde sa cause, `catch {}` sans paramètre
        // compris. Le rappel d'un `.catch()` et une classe maison (`TRPCError`) lui échappent.
        'preserve-caught-error': ['error', { requireCatchParameter: true }],
        'no-useless-catch': 'error',
        // Un `catch` vide se justifie par un commentaire, qui le rend non vide.
        'no-empty': 'error',
        'conventions-ts/catch': [
          'error',
          {
            selector: CATCH_MUET,
            message:
              `un .catch lit l'erreur, puis la rapporte ou la relève avec sa cause ; un repli voulu porte sa directive et sa raison (${ERREURS})`,
          },
        ],
      },
    },
    motDePasse(fichiers, ERREURS),
  ];
}

/**
 * api (par comportement()) et next : pas d'`emailAndPassword` dans la config de Better Auth
 * (references/api-socle.md § Auth) ; `renvoi`, la ligne du registre de son profil.
 */
function motDePasse(fichiers, renvoi) {
  return {
    name: 'conventions-ts/mot-de-passe',
    files: [fichiers],
    plugins: { 'conventions-ts': local() },
    rules: {
      'conventions-ts/mot-de-passe': [
        'error',
        {
          selector:
            "ObjectExpression > Property:matches([key.name='emailAndPassword'], [key.value='emailAndPassword'])",
          message: `connexion par code, jamais de mot de passe : retirer emailAndPassword, le plugin emailOTP connecte (${renvoi})`,
        },
      ],
    },
  };
}

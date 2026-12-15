// Chaque verrou du lint commun voit rougir sa faute : un projet posé sur le disque, un fichier
// fautif, le `ruleId` et un fragment du message. Joué par le workflow de publication du miroir :
// un verrou qui ne tire plus bloque la publication.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import importPlugin from 'eslint-plugin-import';
import reactPlugin from 'eslint-plugin-react';
import tseslint from 'typescript-eslint';
import { comportement, conventions } from '../eslint.mjs';

// Ce que le preset du projet apporte (eslint-config-next ou -expo) ; les blocs qui exigent le
// parseur TypeScript ou React ne posent aucun verrou et restent hors du banc.
const PRESET = {
  plugins: { import: importPlugin, react: reactPlugin },
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  settings: { 'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js'] } } },
};
const HORS_BANC = new Set([
  'conventions-ts/promesses-et-types',
  'conventions-ts/strict',
  'conventions-ts/jsx',
  // Son banc à lui : il lit le CSS du projet par tailwindcss.
  'conventions-ts/design',
  // Typée : son banc à lui, comme strict.
  'conventions-ts/obsolete',
]);

/** Un projet temporaire : `fichiers` = chemin → contenu ; un dossier vide finit par `/`. */
function projet(fichiers) {
  const dir = mkdtempSync(path.join(tmpdir(), 'conventions-ts-'));
  for (const [f, contenu] of Object.entries(fichiers)) {
    const cible = path.join(dir, f);
    if (f.endsWith('/')) {
      mkdirSync(cible, { recursive: true });
      continue;
    }
    mkdirSync(path.dirname(cible), { recursive: true });
    writeFileSync(cible, contenu);
  }
  return dir;
}

/** Les messages d'ESLint sur `fichier`, avec la config de `conventions(options)`. */
async function lint(dir, fichier, options = {}, apres = []) {
  const config = conventions({ dir, type: 'lib', ...options }).filter((b) => !HORS_BANC.has(b.name));
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [PRESET, ...config, ...apres],
  });
  const [resultat] = await eslint.lintFiles([path.join(dir, fichier)]);
  return resultat.messages;
}

/** La faute attendue : une seule, de `ruleId`, dont le message contient `fragment`. */
function rougit(messages, ruleId, fragment) {
  const vus = messages.filter((m) => m.ruleId === ruleId);
  assert.equal(vus.length, 1, `${ruleId} attendue une fois : ${JSON.stringify(messages)}`);
  assert.match(vus[0].message, new RegExp(fragment));
}

const zones = (options) =>
  conventions({ type: 'lib', ...options }).find((b) => b.name === 'conventions-ts/verrous').rules[
    'import/no-restricted-paths'
  ][1].zones;

test('verrou 1 : une feature n’importe pas une autre', async () => {
  const dir = projet({
    'src/features/a/a.ts': "import { b } from '../b/b';\nexport const a = b;\n",
    'src/features/b/b.ts': 'export const b = 1;\n',
  });
  rougit(
    await lint(dir, 'src/features/a/a.ts'),
    'import/no-restricted-paths',
    "une feature n'importe pas une autre",
  );
});

test('verrou 2 : le partagé n’importe ni features/ ni app/', async () => {
  const dir = projet({
    'src/components/c.ts': "import { b } from '../features/b/b';\nexport const c = b;\n",
    'src/features/b/b.ts': 'export const b = 1;\n',
  });
  rougit(await lint(dir, 'src/components/c.ts'), 'import/no-restricted-paths', 'le partagé n');
});

test('verrou 2 : lib/ n’importe ni components/, ni hooks/, ni stores/', async () => {
  const dir = projet({
    'src/lib/l.ts': "import { c } from '../components/c';\nexport const l = c;\n",
    'src/components/c.ts': 'export const c = 1;\n',
  });
  rougit(await lint(dir, 'src/lib/l.ts'), 'import/no-restricted-paths', "lib/ n'importe que lib/");
});

test('verrou 2 : une feature n’importe jamais app/', async () => {
  const dir = projet({
    'src/features/a/a.ts': "import { r } from '../../app/r';\nexport const a = r;\n",
    'src/app/r.ts': 'export const r = 1;\n',
  });
  rougit(
    await lint(dir, 'src/features/a/a.ts'),
    'import/no-restricted-paths',
    "une feature n'importe jamais app/",
  );
});

test('verrou 2 : une route ne prend pas l’intérieur d’une feature', async () => {
  const dir = projet({
    'src/app/dedans.ts': "import { h } from '../features/a/hooks/use-a';\nexport const r = h;\n",
    'src/app/sous-domaine.ts':
      "import { c } from '../features/a/detail/components/c';\nexport const r = c;\n",
    'src/app/entree.ts':
      "import { A } from '../features/a/AScreen';\nimport { D } from '../features/a/detail/DetailScreen';\nimport { d } from '../features/a/a.data';\nexport const r = [A, D, d];\n",
    'src/app/lib.ts': "import { l } from '../features/a/lib/l';\nexport const r = l;\n",
    'src/features/a/hooks/use-a.ts': 'export const h = 1;\n',
    'src/features/a/lib/l.ts': 'export const l = 1;\n',
    'src/features/a/detail/components/c.ts': 'export const c = 1;\n',
    'src/features/a/detail/DetailScreen.ts': 'export const D = 1;\n',
    'src/features/a/AScreen.ts': 'export const A = 1;\n',
    'src/features/a/a.data.ts': 'export const d = 1;\n',
  });
  for (const f of ['src/app/dedans.ts', 'src/app/sous-domaine.ts', 'src/app/lib.ts']) {
    rougit(await lint(dir, f), 'import/no-restricted-paths', "une route prend d'une feature");
  }
  assert.deepEqual(await lint(dir, 'src/app/entree.ts'), []);
});

test('verrous morts : le sens unique ne vise que les dossiers présents, un neuf s’allume seul', () => {
  const dir = projet({ 'src/features/a/': '', 'src/lib/': '' });
  const vises = (z) => z.flatMap((zone) => [zone.target, zone.from].flat());
  assert.deepEqual(
    vises(zones({ dir })).filter((p) => /components|hooks|stores|utils|app/.test(p)),
    [],
  );
  mkdirSync(path.join(dir, 'src/components'));
  assert.ok(vises(zones({ dir })).includes('./src/components'));
});

/** Parmi `fichiers` (créés vides), ceux où `ruleId` tire. */
async function fautifs(fichiers, ruleId, options) {
  const dir = projet(Object.fromEntries(fichiers.map((f) => [f, 'export {};\n'])));
  const vus = [];
  for (const f of fichiers) {
    const messages = await lint(dir, f, options);
    if (messages.some((m) => m.ruleId === ruleId)) vus.push(f);
  }
  return vus;
}

test('lib : le socle, sans arbre', () => {
  const dir = projet({ 'src/features/a/a.ts': '' });
  assert.deepEqual(
    conventions({ dir, type: 'lib' })
      .filter((b) => b.name !== 'conventions-ts/strict')
      .map((b) => [b.name, Object.keys(b.rules)]),
    [
      ['conventions-ts/verrous', ['import/no-restricted-paths']],
      [
        'conventions-ts/promesses-et-types',
        [
          '@typescript-eslint/no-floating-promises',
          '@typescript-eslint/no-misused-promises',
          '@typescript-eslint/consistent-type-imports',
        ],
      ],
      ['conventions-ts/jsx', ['react/no-unescaped-entities']],
      [
        'conventions-ts/directives',
        ['conventions-ts/require-description', 'conventions-ts/no-unlimited-disable'],
      ],
    ],
  );
});

test('sans type, un type inconnu, ou allow en lib : refusés au chargement', () => {
  const dir = projet({ 'src/': '' });
  assert.throws(() => conventions({ dir }), /type requis : conventions\(\{ dir, type: 'expo' \}\)/);
  assert.throws(() => conventions({ dir, type: 'nest' }), /type nest inconnu/);
  assert.throws(
    () => conventions({ dir, type: 'lib', allow: ['services'] }),
    /lib n'a pas d'arbre/,
  );
});

const ARBRE = 'conventions-ts/arbre';

test('arbre expo : hors de l’arbre, refusé', async () => {
  const refuses = ['src/foo.ts', 'src/services/s.ts', 'src/features/weather/domain/d.ts'];
  const vus = await fautifs(
    [
      'src/app/(tabs)/_layout.tsx',
      'src/components/ui/button.tsx',
      'src/lib/db/client.ts',
      'src/features/weather/WeatherScreen.tsx',
      'src/features/weather/hooks/use-forecast.ts',
      ...refuses,
    ],
    ARBRE,
    { type: 'expo' },
  );
  assert.deepEqual(vus, refuses);
  const [m] = await lint(projet({ 'src/foo.ts': '' }), 'src/foo.ts', { type: 'expo' });
  assert.match(m.message, /sort de l'arbre d'une app expo : le ranger.*profils\/expo\.md § Squelette/);
});

test('arbre next : app/ en fichiers de convention et dossiers _privés, pas de feature layout', async () => {
  const refuses = [
    'src/middleware.ts',
    'src/app/blog/columns.tsx',
    'src/features/layout/header.tsx',
  ];
  const vus = await fautifs(
    [
      'src/app/(site)/page.tsx',
      'src/app/blog/[slug]/opengraph-image.tsx',
      'src/app/_lib/fetch.ts',
      'src/app/blog/_components/card.tsx',
      'src/instrumentation.ts',
      'src/sentry.server.config.ts',
      'src/swiper.d.ts',
      'src/features/shop/ShopTemplate.tsx',
      // Seule `layout` est refusée, pas une feature dont le nom commence par elle.
      'src/features/layouts/a.ts',
      'src/features/layout-builder/components/b.tsx',
      ...refuses,
    ],
    ARBRE,
    { type: 'next' },
  );
  assert.deepEqual(vus, refuses);
});

test('arbre api : deux niveaux sous une feature, presque rien à la racine', async () => {
  const refuses = ['src/server.ts', 'src/core/c.ts', 'src/features/team/members/roles/r.ts'];
  const vus = await fautifs(
    [
      'src/root.ts',
      'src/jobs.db.test.ts',
      'src/env.d.ts',
      'src/trpc/trpc.ts',
      'src/lib/mail/send.ts',
      'src/features/team/team.router.ts',
      'src/features/team/members/list.ts',
      'src/features/team/lib/shapes/member.ts',
      ...refuses,
    ],
    ARBRE,
    { type: 'api' },
  );
  assert.deepEqual(vus, refuses);
});

test('allow et __tests__/ : le propre au projet entre dans l’arbre, utils/ compris', async () => {
  // utils/ n'entre que par allow : un dossier créé par le fichier même qu'on lint serait admis.
  const propres = ['src/services/s.ts', 'src/features/a/services/b.ts', 'src/utils/u.ts'];
  const fichiers = [...propres, 'src/features/a/__tests__/a.test.ts'];
  assert.deepEqual(await fautifs(fichiers, ARBRE, { type: 'expo' }), propres);
  assert.deepEqual(
    await fautifs(fichiers, ARBRE, {
      type: 'expo',
      allow: ['services/', 'features/*/services', 'utils'],
    }),
    [],
  );
});

test('arbre d’un projet à la racine (src: ".")', async () => {
  const vus = await fautifs(['app/page.tsx', 'features/a/a.tsx', 'features/a/x/b.ts'], ARBRE, {
    src: '.',
    type: 'next',
  });
  assert.deepEqual(vus, ['features/a/x/b.ts']);
});

test('noms : kebab-case, le point d’entrée en PascalCase, app/ libre', async () => {
  const refuses = [
    'src/components/DroneCard.tsx',
    'src/features/weather/components/WeatherCard.tsx',
    'src/features/weather/WeatherCockpit.tsx',
    'src/features/weather/weatherScreen.tsx',
  ];
  const vus = await fautifs(
    [
      'src/components/drone-card.tsx',
      'src/lib/use-store.data.ts',
      'src/features/weather/WeatherScreen.tsx',
      'src/features/interventions/briefing/CosBriefingScreen.tsx',
      'src/features/shop/ShopTemplate.tsx',
      'src/features/weather/__tests__/weather.test.ts',
      'src/app/[id].tsx',
      ...refuses,
    ],
    'check-file/filename-naming-convention',
    { type: 'expo' },
  );
  assert.deepEqual(vus, refuses);
  rougit(
    await lint(projet({ 'src/components/Drone/d.ts': '' }), 'src/components/Drone/d.ts', {
      type: 'expo',
    }),
    'check-file/folder-naming-convention',
    'Drone/ : renommer en kebab-case',
  );
});

const IMPORTS = 'conventions-ts/no-restricted-imports';

test('../ hors du dossier : refusé, même dans un lib/ et sous un verrou 3 du projet', async () => {
  const dir = projet({
    'src/features/a/a.ts':
      "import { l } from '../../lib/l';\nimport { b } from './b';\nexport const a = l + b;\n",
    'src/features/a/b.ts': 'export const b = 1;\n',
    'src/lib/l.ts': "import { m } from '../lib/m';\nexport const l = m;\n",
    'src/lib/m.ts': 'export const m = 1;\n',
  });
  rougit(await lint(dir, 'src/features/a/a.ts', { type: 'expo' }), IMPORTS, 'importer par @/');
  rougit(await lint(dir, 'src/lib/l.ts', { type: 'next' }), IMPORTS, 'importer par @/');
  // Le verrou 3 d'un projet pose `no-restricted-imports` après conventions() : il ne l'efface pas.
  const verrou3 = { rules: { 'no-restricted-imports': ['error', { paths: ['pg'] }] } };
  rougit(
    await lint(dir, 'src/features/a/a.ts', { type: 'expo' }, [verrou3]),
    IMPORTS,
    'importer par @/',
  );
  // api : un paquet qui exporte ses sources n'a pas d'alias `@/` (celui du client le
  // résoudrait chez lui) ; `../` y reste.
  const surApi = (await lint(dir, 'src/features/a/a.ts', { type: 'api' })).filter(
    (m) => m.ruleId === IMPORTS,
  );
  assert.deepEqual(surApi, []);
});

test('next : Cloudflare hors d’un lib/ refusé, permis dedans, libre en expo', async () => {
  // `cloudflare:test` (le banc de Vitest sur workerd) reste libre : un test l'importe partout.
  const cf =
    "import { env } from 'cloudflare:workers';\nimport o from '@opennextjs/cloudflare';\n" +
    "import { SELF } from 'cloudflare:test';\nexport const x = [env, o, SELF];\n";
  const dir = projet({ 'src/features/a/a.ts': cf, 'src/lib/cf.ts': cf });
  const sur = async (f, type) =>
    (await lint(dir, f, { type })).filter((m) => m.ruleId === IMPORTS).map((m) => m.message);
  const surA = await sur('src/features/a/a.ts', 'next');
  assert.equal(surA.length, 2);
  assert.match(surA[0], /Cloudflare s'importe dans un lib\//);
  assert.deepEqual(await sur('src/lib/cf.ts', 'next'), []);
  assert.deepEqual(await sur('src/features/a/a.ts', 'expo'), []);
});

// Les verrous de tRPC (`type: 'api'`) : `import type` exige le parseur de TypeScript.
async function lintApi(fichiers, fichier, apres = []) {
  const dir = projet(fichiers);
  const config = conventions({ dir, type: 'api' }).filter((b) => !HORS_BANC.has(b.name));
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      PRESET,
      { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
      ...config,
      ...apres,
    ],
  });
  const [resultat] = await eslint.lintFiles([path.join(dir, fichier)]);
  return resultat.messages;
}

const TRPC = 'conventions-ts/trpc';
const HANDLER = 'conventions-ts/handler';
const BASES = 'conventions-ts/bases';
const sur = (messages, ruleId) => messages.filter((m) => m.ruleId === ruleId);

const ACCES = 'conventions-ts/acces';

test('verrou 3 : la base dans les .data.ts et lib/db/ (next), les .data.ts (api), tests compris', async () => {
  const sql = "import { eq } from 'drizzle-orm';\nimport { Pool } from 'pg';\nexport const x = [eq, Pool];\n";
  const dir = projet({
    'src/features/a/a.actions.ts': "import { pgTable } from 'drizzle-orm/pg-core';\nexport const t = pgTable;\n",
    'src/features/a/a.data.ts': sql,
    'src/features/a/a.data.test.ts': sql,
    'src/lib/db/client.ts': sql,
    'src/lib/auth/session.ts': "import { eq } from 'drizzle-orm';\nexport const s = eq;\n",
    'src/features/a/pg-utils.ts': "import { p } from './pg';\nexport const u = p;\n",
    'src/features/a/pg.ts': 'export const p = 1;\n',
    // Le schéma Zod tiré d'une table n'est pas un accès à la base.
    'src/features/a/create.ts':
      "import { createInsertSchema } from 'drizzle-orm/zod';\nexport const s = createInsertSchema;\n",
    'src/features/a/__tests__/seed.ts': sql,
  });
  for (const type of ['next', 'api']) {
    rougit(await lint(dir, 'src/features/a/a.actions.ts', { type }), ACCES, 'la base');
    for (const f of [
      'src/features/a/a.data.ts',
      'src/features/a/a.data.test.ts',
      'src/features/a/pg-utils.ts',
      'src/features/a/create.ts',
      'src/features/a/__tests__/seed.ts',
    ]) {
      assert.deepEqual(sur(await lint(dir, f, { type }), ACCES), [], `${type} ${f}`);
    }
  }
  assert.deepEqual(sur(await lint(dir, 'src/lib/db/client.ts', { type: 'next' }), ACCES), []);
  rougit(await lint(dir, 'src/lib/auth/session.ts', { type: 'next' }), ACCES, 'la base');
  assert.equal(sur(await lint(dir, 'src/lib/db/client.ts', { type: 'api' }), ACCES).length, 2);
  // Sans type, et en expo : la base n'est pas son affaire.
  assert.deepEqual(sur(await lint(dir, 'src/features/a/a.actions.ts'), ACCES), []);
  assert.deepEqual(sur(await lint(dir, 'src/features/a/a.actions.ts', { type: 'expo' }), ACCES), []);
});

test('verrou 3 : le proxy tRPC dans les .queries.ts et lib/ (expo)', async () => {
  const dir = projet({
    'src/features/a/AScreen.tsx': "import { trpc } from '@/lib/trpc';\nexport const A = trpc;\n",
    'src/features/a/hooks/use-a.ts': "import { createTRPCClient } from '@trpc/client';\nexport const h = createTRPCClient;\n",
    'src/features/a/a.queries.ts': "import { trpc } from '@/lib/trpc';\nexport const q = trpc;\n",
    'src/lib/trpc.ts':
      "import { createTRPCClient } from '@trpc/client';\nimport { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';\nexport const trpc = [createTRPCClient, createTRPCOptionsProxy];\n",
  });
  const type = 'expo';
  for (const f of ['src/features/a/AScreen.tsx', 'src/features/a/hooks/use-a.ts']) {
    rougit(await lint(dir, f, { type }), ACCES, 'le proxy tRPC');
  }
  for (const f of ['src/features/a/a.queries.ts', 'src/lib/trpc.ts']) {
    assert.deepEqual(sur(await lint(dir, f, { type }), ACCES), [], f);
  }
  assert.deepEqual(sur(await lint(dir, 'src/features/a/AScreen.tsx', { type: 'next' }), ACCES), []);
});

test('api : un fetch sortant porte son délai', async () => {
  const code = [
    "export const a = fetch('https://x.test');",
    "export const b = fetch('https://x.test', { method: 'POST' });",
    "export const c = fetch('https://x.test', { signal: AbortSignal.timeout(10_000) });",
    // Des options construites ailleurs (un helper, une variable) : le lint ne les lit pas.
    "declare function outbound(ms: number): RequestInit;",
    "export const d = fetch('https://x.test', outbound(5000));",
  ].join('\n');
  const fichiers = { 'src/lib/tiers.ts': code, 'src/lib/tiers.test.ts': code };
  const vus = sur(await lintApi(fichiers, 'src/lib/tiers.ts'), 'conventions-ts/delai');
  assert.deepEqual(vus.map((m) => m.line), [1, 2]);
  assert.match(vus[0].message, /AbortSignal\.timeout/);
  assert.deepEqual(sur(await lintApi(fichiers, 'src/lib/tiers.test.ts'), 'conventions-ts/delai'), []);
});

test('expo : une couleur vient du thème, ni palette ni code en dur', async () => {
  const code = [
    "export const a = 'bg-slate-100 p-2';",
    'export const b = `text-red-500 ${a}`;',
    "export const c = '#ff0000';",
    "export const d = 'rgba(0,0,0,0.5)';",
    "export const e = 'bg-card text-muted-foreground';",
    "export const f = 'id-#3';",
    "export const g = 'p-2 bg-[#1e293b]';",
    'export const h = `text-[rgb(0,0,0)] ${a}`;',
  ].join('\n');
  const dir = projet({ 'src/features/a/a-card.tsx': code, 'src/features/a/__tests__/a.tsx': code });
  const vus = sur(await lint(dir, 'src/features/a/a-card.tsx', { type: 'expo' }), 'conventions-ts/couleurs');
  assert.deepEqual(vus.map((m) => m.line), [1, 2, 3, 4, 7, 8]);
  const teste = await lint(dir, 'src/features/a/__tests__/a.tsx', { type: 'expo' });
  assert.deepEqual(sur(teste, 'conventions-ts/couleurs'), []);
});

test('expo : ni white, ni black, ni opacité sur un token hors de components/ui/', async () => {
  const code = [
    "export const a = 'text-white p-2';",
    "export const b = 'bg-primary/10';",
    'export const c = `active:bg-black ${a}`;',
    "export const d = 'border-border/[0.3]';",
    "export const e = 'border-b-white ring-offset-black';",
    "export const f = 'black';",
    "export const g = 'bg-card text-primary-foreground';",
    "export const h = 'subtext-white';",
    "export const i = '/to-do/[id]';",
    "export const j = 'shadow-black shadow-black/5';",
    "export const k = 'text-sm/6';",
  ].join('\n');
  const dir = projet({
    'src/features/a/a-card.tsx': code,
    'src/components/ui/button.tsx': code,
    'src/features/a/__tests__/a.tsx': code,
  });
  const vus = sur(await lint(dir, 'src/features/a/a-card.tsx', { type: 'expo' }), 'conventions-ts/tokens');
  assert.deepEqual(vus.map((m) => m.line), [1, 2, 3, 4, 5, 6]);
  assert.match(vus[0].message, /token du thème.*profils\/expo\.md § UI, tests et secrets/);
  for (const f of ['src/components/ui/button.tsx', 'src/features/a/__tests__/a.tsx']) {
    assert.deepEqual(sur(await lint(dir, f, { type: 'expo' }), 'conventions-ts/tokens'), [], f);
  }
});

test('expo : une date passe par le module de dates, que l’eslint.config libère', async () => {
  const code = [
    'const d = new Date();',
    "export const a = d.toLocaleDateString('fr-FR');",
    "export const b = d.toLocaleTimeString('fr-FR');",
    "export const c = d.toLocaleString('fr-FR');",
    "export const e = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris' });",
    "export const f = Intl.DateTimeFormat('fr-FR');",
    "export const g = new Intl.NumberFormat('fr-FR').format(1);",
    'export const h = d.toISOString();',
    'export const i = d.getHours() + d.getDate();',
    'd.setHours(0, 0, 0, 0);',
    'export const j = d.getTime() + d.getUTCHours();',
    'd.setFullYear(2026);',
    'export const k = d.getMonth() + d.getDay();',
  ].join('\n');
  const dir = projet({ 'src/features/a/a.ts': code, 'src/utils/date.ts': code });
  const vus = sur(await lint(dir, 'src/features/a/a.ts', { type: 'expo' }), 'conventions-ts/dates');
  assert.deepEqual(vus.map((m) => m.line), [2, 3, 4, 5, 5, 6, 9, 9, 10, 12, 13, 13]);
  assert.match(vus[0].message, /module de dates du projet/);
  const libere = { files: ['src/utils/date.ts'], rules: { 'conventions-ts/dates': 'off' } };
  const module = await lint(dir, 'src/utils/date.ts', { type: 'expo' }, [libere]);
  assert.deepEqual(sur(module, 'conventions-ts/dates'), []);
});

test('expo : un pull-to-refresh sur son geste, une invalidation en onSettled', async () => {
  const code = [
    // Sans parseur TypeScript au banc : du JSX nu.
    'import { R, q, qc } from "./r";',
    '',
    '',
    'export const a = <R refreshing={q.isRefetching} />;',
    'const { isRefetching } = q;',
    'export const b = <R refreshing={isRefetching && true} />;',
    'export const c = { onSuccess: () => qc.invalidateQueries() };',
    'export const d = { onSuccess() { qc.refetchQueries(); } };',
    'export const e = { onSettled: () => qc.invalidateQueries() };',
    'export const f = <R refreshing={false} />;',
    'export const g = <R refreshing={q.isFetching} />;',
    // Ce qui échappe, laissé à la relecture : une fonction passée en onSuccess.
    'const w = () => qc.invalidateQueries();',
    'export const h = { onSuccess: w };',
  ].join('\n');
  const dir = projet({ 'src/features/a/a-list.tsx': code, 'src/features/a/__tests__/a.tsx': code });
  const vus = sur(await lint(dir, 'src/features/a/a-list.tsx', { type: 'expo' }), 'conventions-ts/requetes');
  assert.deepEqual(vus.map((m) => m.line), [4, 6, 7, 8, 11]);
  assert.match(vus[0].message, /pull-to-refresh.*profils\/expo\.md § Données/);
  const teste = await lint(dir, 'src/features/a/__tests__/a.tsx', { type: 'expo' });
  assert.deepEqual(sur(teste, 'conventions-ts/requetes'), []);
});

test('expo : Controller et useController dans components/ui/ seulement', async () => {
  const code =
    "import { Controller, useController, useForm } from 'react-hook-form';\nexport const x = [Controller, useController, useForm];\n";
  const dir = projet({
    'src/features/a/a-form.tsx': code,
    'src/components/ui/form-field.tsx': code,
  });
  const vus = sur(await lint(dir, 'src/features/a/a-form.tsx', { type: 'expo' }), 'conventions-ts/formulaires');
  assert.equal(vus.length, 2);
  assert.match(vus[0].message, /primitive de formulaire/);
  const ui = await lint(dir, 'src/components/ui/form-field.tsx', { type: 'expo' });
  assert.deepEqual(sur(ui, 'conventions-ts/formulaires'), []);
});

test('expo : une feature ne coupe pas le react/forbid-elements du projet', async () => {
  const code = [
    '// eslint-disable-next-line react/forbid-elements -- un bouton fait main',
    'export const a = 1;',
    '// eslint-disable-next-line no-console -- une trace',
    'export const b = 2;',
  ].join('\n');
  // La directive qui se tait elle-même avec le verrou : il rougit quand même.
  const tue = '/* eslint-disable react/forbid-elements, conventions-ts/primitives -- x */\nexport const a = 1;\n';
  const dir = projet({
    'src/features/a/a.ts': code,
    'src/features/a/b.ts': tue,
    'src/components/ui/b.ts': code,
  });
  const vus = sur(await lint(dir, 'src/features/a/a.ts', { type: 'expo' }), 'conventions-ts/primitives');
  assert.deepEqual(vus.map((m) => m.line), [1]);
  assert.match(vus[0].message, /primitive.*profils\/expo\.md § UI, tests et secrets/);
  const tues = sur(await lint(dir, 'src/features/a/b.ts', { type: 'expo' }), 'conventions-ts/primitives');
  assert.equal(tues.length, 2);
  const ui = await lint(dir, 'src/components/ui/b.ts', { type: 'expo' });
  assert.deepEqual(sur(ui, 'conventions-ts/primitives'), []);
});

test('expo : une feature place une primitive, ne la restyle pas (NativeWind sur Tailwind 3)', async () => {
  const card = "import { View } from 'react-native';\nexport const Card = (p: { className?: string }) => <View className={p.className} />;\n";
  const dir = projet({
    // NativeWind sur Tailwind 3 : components.json de shadcn, CSS sans @import "tailwindcss".
    'package.json': '{ "name": "app" }\n',
    'components.json': JSON.stringify({
      tailwind: { config: 'tailwind.config.js', css: 'src/global.css', cssVariables: true },
      aliases: { components: '@/components', ui: '@/components/ui', utils: '@/utils/cn' },
    }),
    'tailwind.config.js': "module.exports = { content: ['./src/**/*.tsx'], presets: [] };\n",
    'src/global.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
    'src/components/ui/card.tsx': card,
    'src/components/ui/carte-pleine.tsx':
      "import { Card } from './card';\nexport const C = () => <Card className=\"p-4 bg-muted\" />;\n",
    'src/features/a/a-card.tsx':
      "import { Card } from '../../components/ui/card';\nexport const A = () => <Card className=\"p-4\" />;\n",
    'src/features/a/b-card.tsx':
      "import { Card } from '../../components/ui/card';\nexport const B = () => <Card className=\"mt-4 w-full\" />;\n",
    'src/features/a/c-card.tsx':
      "import { Card } from '../../components/ui/card';\n// eslint-disable-next-line shadcn/no-restyle -- un ajustement\nexport const C = () => <Card className=\"p-4\" />;\n",
  });
  const RESTYLE = 'shadcn/no-restyle';
  rougit(await lint(dir, 'src/features/a/a-card.tsx', { type: 'expo' }), RESTYLE, 'p-4.*profils/expo\\.md § UI, tests et secrets');
  assert.deepEqual(sur(await lint(dir, 'src/features/a/b-card.tsx', { type: 'expo' }), RESTYLE), []);
  assert.deepEqual(sur(await lint(dir, 'src/components/ui/carte-pleine.tsx', { type: 'expo' }), RESTYLE), []);
  // Le verrou ne se coupe pas dans une feature.
  rougit(await lint(dir, 'src/features/a/c-card.tsx', { type: 'expo' }), 'conventions-ts/primitives', 'shadcn/no-restyle');
  // Un bloc du projet règle la règle sur ses propres fichiers, sans redéclarer le plugin.
  const projetRegle = [{ files: ['src/**/*.tsx'], rules: { [RESTYLE]: ['error', { allow: ['layout', 'spacing'] }] } }];
  assert.deepEqual(sur(await lint(dir, 'src/features/a/a-card.tsx', { type: 'expo' }, projetRegle), RESTYLE), []);
  // En next, le même verrou vient de design() : pas de second bloc.
  assert.ok(!conventions({ dir, type: 'next' }).some((b) => b.name === 'conventions-ts/restyle'));
});

test('next : le design suit les tokens du CSS du projet (@shadcn/lint)', async () => {
  const dir = projet({
    'components.json': JSON.stringify({
      tailwind: { css: 'src/app/globals.css' },
      aliases: { components: '@/components', ui: '@/components/ui' },
    }),
    'src/app/globals.css':
      '@import "tailwindcss";\n@theme inline {\n  --color-*: initial;\n  --color-primary: #000;\n}\n',
    'src/features/a/a-card.tsx':
      'export const A = () => <p className="text-red-500 text-primary">a</p>;\n',
    'src/features/a/b-card.tsx': 'export const B = () => <p className="text-primary">b</p>;\n',
  });
  mkdirSync(path.join(dir, 'node_modules'));
  symlinkSync(path.join(import.meta.dirname, '../node_modules/tailwindcss'), path.join(dir, 'node_modules/tailwindcss'));
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [PRESET, ...conventions({ dir, type: 'next' }).filter((b) => /^conventions-ts\/(design|shadcn)/.test(b.name))],
  });
  const resultats = await eslint.lintFiles([path.join(dir, 'src/features/a/*.tsx')]);
  const [a, b] = resultats.sort((x, y) => x.filePath.localeCompare(y.filePath));
  rougit(a.messages, 'shadcn/no-raw-colors', 'profils/next.md § UI et tests');
  assert.deepEqual(b.messages, []);
});

test('next : design fermé (logiciel) ou libre (site), une faute par règle de @shadcn/lint', async () => {
  const fautes = {
    'shadcn/no-raw-colors': '<p className="text-red-500">a</p>',
    'shadcn/require-static-classes': '<Button className={`text-${c}`}>a</Button>',
    'shadcn/no-restyle': '<Button className="p-4">a</Button>',
    'shadcn/no-unknown-classes': '<p className="maclasse">a</p>',
    'shadcn/no-arbitrary-values': '<p className="w-[13px]">a</p>',
    'shadcn/no-inline-styles': "<p style={{ color: 'red' }}>a</p>",
  };
  const regles = Object.keys(fautes);
  const nom = (r) => `src/features/a/${r.slice('shadcn/'.length)}.tsx`;
  const dir = projet({
    'components.json': JSON.stringify({
      tailwind: { css: 'src/app/globals.css' },
      aliases: { components: '@/components', ui: '@/components/ui' },
    }),
    'src/app/globals.css':
      '@import "tailwindcss";\n@theme inline {\n  --color-*: initial;\n  --color-primary: #000;\n}\n',
    'src/components/ui/button.tsx':
      'export const Button = (p: { className?: string; children?: unknown }) => <button className={p.className}>{p.children as string}</button>;\n',
    ...Object.fromEntries(
      regles.map((r) => [
        nom(r),
        `import { Button } from '../../components/ui/button';\nconst c = 'primary';\nexport const A = () => ${fautes[r]};\nexport const u = [Button, c];\n`,
      ]),
    ),
  });
  mkdirSync(path.join(dir, 'node_modules'));
  symlinkSync(path.join(import.meta.dirname, '../node_modules/tailwindcss'), path.join(dir, 'node_modules/tailwindcss'));
  const tirees = async (design) => {
    const options = design ? { dir, type: 'next', design } : { dir, type: 'next' };
    const eslint = new ESLint({
      cwd: dir,
      overrideConfigFile: true,
      overrideConfig: [PRESET, ...conventions(options).filter((b) => /^conventions-ts\/(design|shadcn)/.test(b.name))],
    });
    const vues = [];
    for (const r of regles) {
      const [res] = await eslint.lintFiles([path.join(dir, nom(r))]);
      if (res.messages.some((m) => m.ruleId === r)) vues.push(r);
    }
    return vues;
  };
  assert.deepEqual(await tirees(), regles, 'fermé par défaut : les six');
  assert.deepEqual(await tirees('ferme'), regles);
  assert.deepEqual(await tirees('libre'), [
    'shadcn/no-raw-colors',
    'shadcn/require-static-classes',
    'shadcn/no-restyle',
  ]);
});

test('next : un <button> brut hors de components/ui/, refusé dans les deux designs', async () => {
  const bouton = 'export const A = () => <button type="button">a</button>;\n';
  const dir = projet({
    'src/features/a/a-card.tsx': bouton,
    'src/app/page.tsx': bouton,
    'src/components/menu.tsx': bouton,
    'src/components/ui/button.tsx': bouton,
    'src/features/a/a-card.test.tsx': bouton,
  });
  const BOUTON = 'react/forbid-elements';
  for (const design of ['ferme', 'libre']) {
    for (const f of ['src/features/a/a-card.tsx', 'src/app/page.tsx', 'src/components/menu.tsx']) {
      rougit(await lint(dir, f, { type: 'next', design }), BOUTON, 'components/ui/.*profils/next\\.md § UI et tests');
    }
    for (const f of ['src/components/ui/button.tsx', 'src/features/a/a-card.test.tsx']) {
      assert.deepEqual(sur(await lint(dir, f, { type: 'next', design }), BOUTON), [], `${design} ${f}`);
    }
  }
  // Un projet à la racine : ni ses e-mails ni ses scripts, hors de l'app.
  const racine = projet({ 'app/': '', 'emails/a.tsx': bouton, 'emails/a.data.ts': 'export const a = 1;\n' });
  for (const f of ['emails/a.tsx', 'emails/a.data.ts']) {
    const vus = await lint(racine, f, { type: 'next', src: '.' });
    assert.deepEqual([...sur(vus, BOUTON), ...sur(vus, 'conventions-ts/server-only')], [], f);
  }
  // Ailleurs qu'en next, le bouton reste au projet.
  assert.deepEqual(sur(await lint(dir, 'src/features/a/a-card.tsx', { type: 'expo' }), BOUTON), []);
});

test('next : <select> et <textarea> bruts hors de components/ui/, refusés dans les deux designs', async () => {
  const champs = {
    select: 'export const A = () => <select><option>a</option></select>;\n',
    textarea: 'export const A = () => <textarea />;\n',
  };
  const FORBID = 'react/forbid-elements';
  for (const [element, code] of Object.entries(champs)) {
    const dir = projet({
      'src/features/a/a-form.tsx': code,
      'src/components/ui/champ.tsx': code,
      'src/features/a/a-form.test.tsx': code,
    });
    for (const design of ['ferme', 'libre']) {
      rougit(
        await lint(dir, 'src/features/a/a-form.tsx', { type: 'next', design }),
        FORBID,
        `<${element}>.*components/ui/.*profils/next\\.md § UI et tests`,
      );
      for (const f of ['src/components/ui/champ.tsx', 'src/features/a/a-form.test.tsx']) {
        assert.deepEqual(sur(await lint(dir, f, { type: 'next', design }), FORBID), [], `${element} ${design} ${f}`);
      }
    }
  }
});

test('next et expo : la lib headless ne s’importe que dans components/ui/', async () => {
  const HEADLESS = 'conventions-ts/headless';
  const next = {
    "import { Dialog } from '@base-ui/react/dialog';": true,
    "import { Menu } from '@base-ui/react';": true,
    "import * as Dialog from '@radix-ui/react-dialog';": true,
    "import { Dialog } from 'radix-ui';": true,
    "import { cn } from '@/lib/utils';": false,
    "import { x } from '@/lib/radix-ui';": false,
  };
  const expo = {
    "import * as Dialog from '@rn-primitives/dialog';": true,
    "import { Portal } from '@rn-primitives/portal';": true,
    "import { PortalHost } from '@rn-primitives/portal';": false,
  };
  for (const [type, imports, ui] of [
    ['next', next, '@base-ui/react/dialog'],
    ['expo', expo, '@rn-primitives/dialog'],
  ]) {
    for (const [ligne, refuse] of Object.entries(imports)) {
      const code = `${ligne}\nexport const x = 1;\n`;
      const dir = projet({
        'src/features/a/a-card.tsx': code,
        'src/app/page.tsx': code,
        'src/components/menu.tsx': code,
        'src/components/ui/dialog.tsx': `import * as D from '${ui}';\nexport const x = D;\n`,
        'src/features/a/a-card.test.tsx': code,
      });
      for (const f of ['src/features/a/a-card.tsx', 'src/app/page.tsx', 'src/components/menu.tsx']) {
        const vus = sur(await lint(dir, f, { type }), HEADLESS);
        if (refuse) {
          assert.equal(vus.length, 1, `${type} ${f} ${ligne}`);
          assert.match(vus[0].message, new RegExp(`components/ui/.*profils/${type}\\.md`));
        } else assert.deepEqual(vus, [], `${type} ${f} ${ligne}`);
      }
      for (const f of ['src/components/ui/dialog.tsx', 'src/features/a/a-card.test.tsx']) {
        assert.deepEqual(sur(await lint(dir, f, { type }), HEADLESS), [], `${type} ${f}`);
      }
    }
  }
  // Un projet à la racine : ses primitives restent libres, le reste de l'app non.
  const racine = projet({
    'app/': '',
    'components/ui/dialog.tsx': "import * as D from '@base-ui/react/dialog';\nexport const x = D;\n",
    'components/menu.tsx': "import * as D from '@base-ui/react/dialog';\nexport const x = D;\n",
  });
  assert.deepEqual(sur(await lint(racine, 'components/ui/dialog.tsx', { type: 'next', src: '.' }), HEADLESS), []);
  assert.equal(sur(await lint(racine, 'components/menu.tsx', { type: 'next', src: '.' }), HEADLESS).length, 1);
  // Le verrou des imports (`../`) et celui-ci ne s'effacent pas l'un l'autre dans un même fichier.
  const dir = projet({
    'src/features/a/a-card.tsx':
      "import { Dialog } from '@base-ui/react/dialog';\nimport { b } from '../b/b';\nexport const x = [Dialog, b];\n",
    'src/features/b/b.ts': 'export const b = 1;\n',
  });
  const vus = await lint(dir, 'src/features/a/a-card.tsx', { type: 'next' });
  assert.equal(sur(vus, HEADLESS).length, 1);
  assert.equal(sur(vus, 'conventions-ts/no-restricted-imports').length, 1);
  // En expo, une feature ne coupe pas ce verrou.
  const coupe = projet({
    'src/features/a/a-card.tsx':
      "// eslint-disable-next-line conventions-ts/headless -- un dialog fait main\nimport * as D from '@rn-primitives/dialog';\nexport const x = D;\n",
  });
  rougit(await lint(coupe, 'src/features/a/a-card.tsx', { type: 'expo' }), 'conventions-ts/primitives', 'conventions-ts/headless');
});

test('next : un .data.ts commence par import server-only', async () => {
  const dir = projet({
    'src/features/a/a.data.ts': "import { db } from '@/lib/db';\nexport const a = db;\n",
    'src/features/a/b.data.ts': "import { db } from '@/lib/db';\nimport 'server-only';\nexport const b = db;\n",
    'src/features/a/c.data.ts': "// La lecture des c.\nimport 'server-only';\nimport { db } from '@/lib/db';\nexport const c = db;\n",
    'src/features/a/d.data.test.ts': "import { a } from './a.data';\nexport const d = a;\n",
    'src/features/a/e.data.ts': '',
    'src/features/a/__tests__/f.data.ts': "import { db } from '@/lib/db';\nexport const f = db;\n",
  });
  const SERVEUR = 'conventions-ts/server-only';
  for (const f of ['src/features/a/a.data.ts', 'src/features/a/b.data.ts']) {
    rougit(await lint(dir, f, { type: 'next' }), SERVEUR, "import 'server-only'.*profils/next\\.md § Données");
  }
  for (const f of [
    'src/features/a/c.data.ts',
    'src/features/a/d.data.test.ts',
    'src/features/a/e.data.ts',
    'src/features/a/__tests__/f.data.ts',
  ]) {
    assert.deepEqual(sur(await lint(dir, f, { type: 'next' }), SERVEUR), [], f);
  }
  // Une API n'est pas du Next : son .data.ts ne porte pas server-only.
  assert.deepEqual(sur(await lint(dir, 'src/features/a/a.data.ts', { type: 'api' }), SERVEUR), []);
});

test('design : en next seulement, ferme ou libre, refusé au chargement sinon', () => {
  const dir = projet({ 'src/': '' });
  assert.throws(() => conventions({ dir, type: 'expo', design: 'libre' }), /design ne vaut qu'en next/);
  assert.throws(() => conventions({ dir, type: 'next', design: 'autre' }), /design autre inconnu \(ferme ou libre\)/);
});


test('api, verrou 1 : @trpc/server en valeur dans src/trpc/trpc.ts seulement', async () => {
  const fichiers = {
    'src/trpc/trpc.ts': "import { initTRPC } from '@trpc/server';\nexport const t = initTRPC;\n",
    'src/features/posts/by-id.ts':
      "import { TRPCError } from '@trpc/server';\n" +
      "import type { TRPCRouterRecord } from '@trpc/server';\n" +
      "export { initTRPC } from '@trpc/server';\n" +
      'export const r: TRPCRouterRecord = {};\nexport const e = TRPCError;\n',
    'src/lib/observability/http.ts':
      "import { getHTTPStatusCodeFromError } from '@trpc/server/http';\n" +
      'export const s = getHTTPStatusCodeFromError;\n',
  };
  const fautes = sur(await lintApi(fichiers, 'src/features/posts/by-id.ts'), TRPC);
  assert.equal(fautes.length, 2, JSON.stringify(fautes));
  assert.match(fautes[0].message, /seulement dans src\/trpc\/trpc\.ts/);
  assert.deepEqual(sur(await lintApi(fichiers, 'src/trpc/trpc.ts'), TRPC), []);
  assert.deepEqual(sur(await lintApi(fichiers, 'src/lib/observability/http.ts'), TRPC), []);
});

test('api, verrou 4 : un handler tient en un appel, une base ne naît que dans une action', async () => {
  const base = "import { orgProcedure } from '../../trpc/trpc.ts';\n";
  const fichiers = {
    'src/trpc/trpc.ts':
      'export const orgProcedure = {} as any;\nexport const sessionProcedure = {} as any;\n' +
      'export const createTRPCRouter = {} as any;\nexport class TRPCError extends Error {}\n' +
      'export type Actor = { orgId: string };\n',
    'src/features/posts/by-id.ts':
      base +
      "import { getPost } from './posts.data.ts';\n" +
      'export const a = orgProcedure.query(async ({ ctx }) => { return getPost(ctx.db); });\n' +
      'export const b = orgProcedure.query(({ ctx }) => ctx.db.select());\n' +
      'export const c = orgProcedure.mutation(({ ctx: { db } }) => getPost(db));\n',
    'src/features/posts/list.ts':
      base +
      "import { listPosts } from './posts.data.ts';\n" +
      'export const postsList = orgProcedure.query(({ ctx, input }) => listPosts(ctx.db, ctx.actor, input));\n',
    'src/features/posts/posts.data.ts':
      "import { TRPCError, sessionProcedure, type Actor } from '../../trpc/trpc.ts';\n" +
      'export const y = sessionProcedure.query(async () => { return 1; });\n' +
      'export const getPost = (db: unknown, a?: Actor) => { if (!db) throw new TRPCError(); return a; };\n' +
      'export const listPosts = getPost;\n',
    'src/features/posts/posts.jobs.ts': base + 'export const j = orgProcedure;\n',
    'src/features/posts/lib/shapes.ts': base + 'export const s = orgProcedure;\n',
    'src/lib/mail/send.ts':
      "import { createTRPCRouter } from '../../trpc/trpc';\nexport const m = createTRPCRouter;\n",
  };
  // Un bloc du projet qui pose les règles natives après conventions() ne les efface pas.
  const projetApres = [
    {
      rules: {
        'no-restricted-syntax': ['error', 'WithStatement'],
        'no-restricted-imports': ['error', 'pg'],
      },
    },
  ];
  const handler = sur(await lintApi(fichiers, 'src/features/posts/by-id.ts', projetApres), HANDLER);
  // Une faute par forme : le bloc, la requête sur ctx.db, ctx.db déstructuré.
  assert.deepEqual(
    handler.map((m) => m.line),
    [3, 4, 5],
    JSON.stringify(handler),
  );
  assert.match(handler[0].message, /une flèche qui rend l'appel/);
  assert.match(handler[1].message, /ctx\.db se passe au \.data\.ts/);
  assert.match(handler[2].message, /\{ db \} déstructuré/);
  assert.deepEqual(await lintApi(fichiers, 'src/features/posts/list.ts'), []);
  for (const f of [
    'src/features/posts/posts.data.ts',
    'src/features/posts/posts.jobs.ts',
    'src/features/posts/lib/shapes.ts',
    'src/lib/mail/send.ts',
  ]) {
    const messages = await lintApi(fichiers, f, projetApres);
    assert.deepEqual(sur(messages, HANDLER), [], f);
    rougit(messages, BASES, 'une procédure naît dans son fichier d');
  }
});

test('api, verrou 5 : src/trpc/ n’importe aucune feature', async () => {
  const fichiers = {
    'src/trpc/trpc.ts': "import { x } from '../features/posts/posts.data.ts';\nexport const y = x;\n",
    'src/features/posts/posts.data.ts': 'export const x = 1;\n',
  };
  rougit(
    await lintApi(fichiers, 'src/trpc/trpc.ts'),
    'import/no-restricted-paths',
    "src/trpc/ n'importe aucune feature",
  );
  // Hors du type api, ni la zone ni les verrous de tRPC.
  const dir = projet(fichiers);
  assert.ok(!zones({ dir, type: 'expo' }).some((z) => z.message.startsWith('src/trpc/')));
  const blocs = conventions({ dir, type: 'expo' }).map((b) => b.name);
  assert.ok(!blocs.includes(TRPC) && !blocs.includes(HANDLER) && !blocs.includes(BASES));
});

// Les règles de comportement du serveur (`comportement()`) : typées, donc sous le parseur de
// TypeScript, avec le tsconfig d'un projet.
const TSCONFIG = JSON.stringify({
  compilerOptions: { strict: true, target: 'ES2022', module: 'preserve', types: [] },
  include: ['src'],
});

/**
 * Les messages d'ESLint sur `fichier` sous `comportement()`, suivi des blocs `apres` (une fonction
 * du dossier du projet, pour des blocs de conventions()).
 */
async function lintServeur(fichiers, fichier, apres = []) {
  const dir = projet({ 'tsconfig.json': TSCONFIG, ...fichiers });
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.ts'],
        languageOptions: { parser: tseslint.parser },
        plugins: { '@typescript-eslint': tseslint.plugin },
      },
      ...comportement({ dir }),
      ...(typeof apres === 'function' ? apres(dir) : apres),
    ],
  });
  const [resultat] = await eslint.lintFiles([path.join(dir, fichier)]);
  return resultat.messages;
}

const regles = (messages) => messages.map((m) => m.ruleId).sort();

test('strict : le preset de typescript-eslint pour tout type, ses règles bruyantes coupées', async () => {
  const lib = conventions({ dir: projet({ 'src/': '' }), type: 'lib' });
  assert.ok(lib.some((b) => b.name === 'conventions-ts/strict'));
  const code = 'export async function f(): Promise<number> {\n  return await 1;\n}\n';
  const dir = projet({ 'tsconfig.json': TSCONFIG, 'src/lib/a.ts': code });
  const blocs = conventions({ dir, type: 'api' });
  const noms = blocs.map((b) => b.name);
  const { rules } = blocs.find((b) => b.name === 'conventions-ts/strict');
  assert.equal(rules['@typescript-eslint/no-deprecated'], 'off');
  // Le bloc `eslint-recommended` du preset reste dehors : il couperait `no-unreachable`.
  assert.equal(rules['no-unreachable'], undefined);
  assert.equal(rules['prefer-const'], 'error');
  // Le réglage de RHF (`checksVoidReturn`) vient après le preset : il gagne.
  assert.ok(noms.indexOf('conventions-ts/strict') < noms.indexOf('conventions-ts/promesses-et-types'));
  const strict = blocs.filter((b) => b.name === 'conventions-ts/strict');
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.ts'],
        languageOptions: { parser: tseslint.parser },
        plugins: { '@typescript-eslint': tseslint.plugin },
      },
      ...strict,
    ],
  });
  const [resultat] = await eslint.lintFiles([path.join(dir, 'src/lib/a.ts')]);
  assert.deepEqual(regles(resultat.messages), [
    '@typescript-eslint/await-thenable',
    '@typescript-eslint/return-await',
  ]);
});

test('expo : une API dépréciée refusée, permise ailleurs', async () => {
  const code =
    '/** @deprecated utiliser neuf */\nfunction vieux(): number {\n  return 1;\n}\nexport const a = vieux();\n';
  const deprecies = async (type) => {
    const dir = projet({ 'tsconfig.json': TSCONFIG, 'src/lib/a.ts': code });
    const eslint = new ESLint({
      cwd: dir,
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ['**/*.ts'],
          languageOptions: { parser: tseslint.parser },
          plugins: { '@typescript-eslint': tseslint.plugin },
        },
        ...conventions({ dir, type }).filter((b) =>
          ['conventions-ts/strict', 'conventions-ts/obsolete'].includes(b.name),
        ),
      ],
    });
    const [resultat] = await eslint.lintFiles([path.join(dir, 'src/lib/a.ts')]);
    return sur(resultat.messages, '@typescript-eslint/no-deprecated');
  };
  assert.deepEqual((await deprecies('expo')).map((m) => m.line), [5]);
  assert.deepEqual(await deprecies('api'), []);
});

test('comportement : console et @sentry/* seulement dans lib/observability/', async () => {
  const source =
    "import * as Sentry from '@sentry/node';\n" +
    "console.error('a');\nglobalThis.console.warn('b');\nexport const s = Sentry;\n";
  const fichiers = {
    'src/features/a/a.ts': source,
    'src/lib/observability/logger.ts': source,
  };
  const attendues = ['conventions-ts/console', 'conventions-ts/console', 'conventions-ts/sentry'];
  const dehors = await lintServeur(fichiers, 'src/features/a/a.ts');
  assert.deepEqual(regles(dehors), attendues);
  assert.match(dehors.find((m) => m.ruleId === 'conventions-ts/console').message, /observability/);
  assert.deepEqual(await lintServeur(fichiers, 'src/lib/observability/logger.ts'), []);
  // Un bloc du projet qui pose les règles natives après comportement() ne l'efface pas.
  const projetApres = {
    rules: {
      'no-restricted-globals': ['error', 'event'],
      'no-restricted-imports': ['error', 'pg'],
      'no-restricted-syntax': ['error', 'WithStatement'],
    },
  };
  assert.deepEqual(
    regles(await lintServeur(fichiers, 'src/features/a/a.ts', [projetApres])),
    attendues,
  );
});

test('comportement : la connexion sans mot de passe, dans tout paquet du serveur', async () => {
  const fichiers = {
    'src/auth.ts': [
      'export const a = { emailAndPassword: { enabled: true } };',
      "export const b = { 'emailAndPassword': { enabled: false } };",
      // Lire l'option, ou un autre plugin : rien à refuser.
      'export const c = (o: { emailAndPassword?: unknown }) => o.emailAndPassword;',
      'export const d = { emailOTP: { expiresIn: 600 } };',
    ].join('\n'),
  };
  const vus = (await lintServeur(fichiers, 'src/auth.ts')).filter(
    (m) => m.ruleId === 'conventions-ts/mot-de-passe',
  );
  assert.deepEqual(vus.map((m) => m.line), [1, 2]);
  assert.match(vus[0].message, /jamais de mot de passe/);
});

test('next : la connexion sans mot de passe, permise en expo', async () => {
  const dir = projet({
    'src/lib/auth/auth.ts':
      'export const a = { emailAndPassword: { enabled: true } };\nexport const d = { emailOTP: {} };\n',
  });
  const vus = async (type) =>
    sur(await lint(dir, 'src/lib/auth/auth.ts', { type }), 'conventions-ts/mot-de-passe');
  assert.deepEqual((await vus('next')).map((m) => m.line), [1]);
  assert.deepEqual(await vus('expo'), []);
});

/** Les blocs `noms` de conventions() en `lib`, pour un banc de comportement(). */
const blocsLib = (noms) => (dir) =>
  conventions({ dir, type: 'lib' }).filter((b) => noms.includes(b.name));

test('comportement et strict : une Error levée, sa cause gardée, aucun catch muet', async () => {
  const fautes = [
    'export async function f(x: unknown): Promise<number> {',
    "  if (x === 1) throw 'non';",
    // Un `any` levé (une réponse JSON) n'est pas une `Error` : refusé aussi.
    "  if (x === 3) throw JSON.parse('{}');",
    "  if (x === 2) return Promise.reject('non');",
    "  try { JSON.parse(String(x)); } catch (e) { throw new Error('illisible'); }",
    "  try { JSON.parse(String(x)); } catch { throw new Error('illisible'); }",
    '  try { JSON.parse(String(x)); } catch (e) { throw e; }',
    '  try { JSON.parse(String(x)); } catch {}',
    '  await Promise.resolve().catch(() => {});',
    '  await Promise.resolve().catch(() => undefined);',
    '  await Promise.resolve().catch((e: unknown) => {});',
    '  try { return Promise.resolve(1); } finally { JSON.parse(String(x)); }',
    '}',
  ].join('\n');
  // Les trois premières viennent de `strict`, que tout type pose ; le reste de `strict` (une
  // variable `e` jamais lue) ne compte pas ici.
  const vus = await lintServeur({ 'src/a.ts': fautes }, 'src/a.ts', blocsLib(['conventions-ts/strict']));
  const SUIVIES = /^(@typescript-eslint\/(only-throw-error|prefer-promise-reject-errors|return-await)|conventions-ts\/catch|no-empty|no-useless-catch|preserve-caught-error)$/;
  assert.deepEqual(regles(vus.filter((m) => SUIVIES.test(m.ruleId))), [
    '@typescript-eslint/only-throw-error',
    '@typescript-eslint/only-throw-error',
    '@typescript-eslint/prefer-promise-reject-errors',
    '@typescript-eslint/return-await',
    'conventions-ts/catch',
    'conventions-ts/catch',
    'conventions-ts/catch',
    'no-empty',
    'no-useless-catch',
    'preserve-caught-error',
    'preserve-caught-error',
  ]);
  const juste = [
    'declare function reportError(e: unknown): void;',
    // Un traducteur d'erreur relève ce qu'il ne traduit pas (profils/api.md § Accès aux données).
    'export function traduire(e: unknown): never { throw e; }',
    'export async function f(x: unknown): Promise<number> {',
    "  if (x === 1) throw new Error('non');",
    "  try { JSON.parse(String(x)); } catch (e) { throw new Error('illisible', { cause: e }); }",
    '  try { JSON.parse(String(x)); } catch { /* un JSON illisible vaut une absence */ }',
    '  await Promise.resolve().catch((e: unknown) => reportError(e));',
    '  try { return await Promise.resolve(1); } finally { JSON.parse(String(x)); }',
    '}',
  ].join('\n');
  const justes = await lintServeur({ 'src/a.ts': juste }, 'src/a.ts', blocsLib(['conventions-ts/strict']));
  assert.deepEqual(justes.filter((m) => SUIVIES.test(m.ruleId)), []);
});

test('directives : une directive nomme sa règle, porte sa raison et sert', async () => {
  const sur = async (source) =>
    lintServeur({ 'src/a.ts': source }, 'src/a.ts', blocsLib(['conventions-ts/directives']));
  const directive = '// eslint-disable-next-line conventions-ts/console';
  assert.deepEqual(regles(await sur(`${directive}\nconsole.log(1);\n`)), [
    'conventions-ts/require-description',
  ]);
  assert.deepEqual(await sur(`${directive} -- la trace du démarrage\nconsole.log(1);\n`), []);
  // La paire disable/enable : la raison sur le disable seul (socle.md § TypeScript).
  const paire = '/* eslint-disable conventions-ts/console -- la trace */\nconsole.log(1);\n/* eslint-enable conventions-ts/console */\n';
  assert.deepEqual(await sur(paire), []);
  assert.deepEqual(regles(await sur('/* eslint-disable -- tout le fichier */\nconsole.log(1);\n')), [
    'conventions-ts/no-unlimited-disable',
  ]);
  const inutile = await sur('// eslint-disable-next-line no-empty -- rien à couper\nexport {};\n');
  assert.equal(inutile.length, 1);
  // Le défaut d'ESLint, en warn : `--max-warnings 0` la refuse.
  assert.equal(inutile[0].severity, 1);
  assert.match(inutile[0].message, /Unused eslint-disable directive/);
});

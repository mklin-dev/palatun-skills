#!/usr/bin/env node
// `new:check` (references/api-socle.md § Le générateur) : les générateurs du `plopfile.mjs` de la
// racine (`api()`, api.mjs), prouvés sur une copie jetable du dépôt, lancée de sa racine. La copie
// prend les fichiers que git suit ou ne cache pas (tout l'arbre hors d'un dépôt git), jamais
// `node_modules` (ceux du dépôt sont liés) ni un `.env` autre que `.env.schema`. Une feature neuve
// (une query sous une ressource neuve, une mutation à sa racine), une mutation sous une ressource
// existante s'il y en a une ; puis, dans l'ordre :
//   1. types, lint, knip (les deux passes) et Prettier de l'API passent ;
//   2. les tests de structure (`root.test.ts`, `trpc/isolation.test.ts`) rougissent : les tests
//      d'isolation générés sont des `it.todo` ;
//   3. ces `it.todo` devenus de vrais `it`, ils passent : la forme générée est celle que le dépôt
//      exige, noms et blocs d'isolation compris ;
//   4. la feature retirée de root.ts, `knip --production` signale son routeur.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const fail = (message, out = '') => {
  throw new Error(`${message}\n${out}`);
};

// Les fichiers du dépôt, relatifs à sa racine : ceux de git (suivis, ou nouveaux et non ignorés) ;
// hors d'un dépôt git seulement, tout l'arbre. Jamais `node_modules`, `.git`, ni un secret de la
// stack locale.
function filesOf(root) {
  const inGit = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: root }).status === 0;
  let all;
  if (inGit) {
    const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (git.status !== 0) fail('git ls-files a échoué', git.stderr ?? String(git.error));
    all = git.stdout.split('\0').filter(Boolean);
  } else all = readdirSync(root, { recursive: true, encoding: 'utf8' });
  return all.filter((path) => {
    const parts = path.split(sep);
    const name = parts.at(-1) ?? '';
    if (parts.includes('node_modules') || parts.includes('.git')) return false;
    if (/^\.env/.test(name) && name !== '.env.schema') return false;
    const full = join(root, path);
    return lstatSync(full, { throwIfNoEntry: false })?.isDirectory() === false;
  });
}

const COPY = mkdtempSync(join(tmpdir(), 'conventions-ts-new-check-'));
const bin = (name) => join(ROOT, 'node_modules/.bin', name);
const run = (name, args, cwd = COPY) =>
  execFileSync(bin(name), args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
const edit = (path, change) => writeFileSync(path, change(readFileSync(path, 'utf8')));

try {
  const files = filesOf(ROOT);
  for (const f of files) {
    mkdirSync(dirname(join(COPY, f)), { recursive: true });
    // Un lien reste un lien (`.agents/skills/conventions-ts` → node_modules) : cpSync le suivrait.
    if (lstatSync(join(ROOT, f)).isSymbolicLink())
      symlinkSync(readlinkSync(join(ROOT, f)), join(COPY, f));
    else cpSync(join(ROOT, f), join(COPY, f));
  }
  // Les `node_modules` de la racine et de chaque paquet, liés.
  const packages = new Set(
    files.filter((f) => f.split(sep).at(-1) === 'package.json').map((f) => dirname(f)),
  );
  for (const p of packages) {
    if (existsSync(join(ROOT, p, 'node_modules')))
      symlinkSync(join(ROOT, p, 'node_modules'), join(COPY, p, 'node_modules'));
  }

  // node-plop, celui de plop : le projet n'a que plop en dépendance.
  const fromPlop = createRequire(createRequire(join(ROOT, 'package.json')).resolve('plop'));
  const { default: nodePlop } = await import(pathToFileURL(fromPlop.resolve('node-plop')).href);
  const plop = await nodePlop(join(COPY, 'plopfile.mjs'));
  const src = normalize(plop.getGenerator('feature').src ?? '');
  if (src === '.') fail('le plopfile ne pose pas les générateurs de conventions-ts (api(), plop/api.mjs)');
  const API = join(COPY, src);
  // Le paquet de l'API : le dossier du `package.json` le plus proche de son `src/`.
  let pkg = dirname(src);
  while (pkg !== '.' && !packages.has(pkg)) pkg = dirname(pkg);

  const generate = async (name, answers) => {
    const { failures } = await plop.getGenerator(name).runActions(answers);
    if (failures.length > 0) fail(`${name} : ${JSON.stringify(failures)}`);
  };
  // Une ressource existante : le premier dossier sous une feature qui porte une action.
  const existing = readdirSync(join(API, 'features'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((f) =>
      readdirSync(join(API, 'features', f.name), { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name !== 'lib')
        .map((r) => ({ feature: f.name, resource: r.name })),
    )[0];

  await generate('feature', { feature: 'zz-check' });
  const procedures = [
    { feature: 'zz-check', resource: 'widgets', action: 'list', kind: 'query' },
    { feature: 'zz-check', resource: '-', action: 'set-up', kind: 'mutation' },
    ...(existing ? [{ ...existing, action: 'zz-check', kind: 'mutation' }] : []),
  ];
  for (const p of procedures) await generate('procedure', p);
  const camel = (kebab) => kebab.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
  const keys = procedures.map((p) =>
    [p.feature, p.resource === '-' ? '' : p.resource, p.action].filter(Boolean).map(camel).join('.'),
  );

  // 1.
  run('tsc', ['--noEmit', '-p', pkg]);
  run('eslint', ['.', '--max-warnings', '0'], join(COPY, pkg));
  run('knip', ['--no-progress']);
  run('knip', ['--production', '--include', 'files', '--no-progress']);
  if (existsSync(bin('prettier'))) run('prettier', ['--check', src]);

  // 2.
  const structure = () =>
    spawnSync(
      bin('vitest'),
      ['run', join(src, 'root.test.ts'), join(src, 'trpc/isolation.test.ts')],
      { cwd: COPY, encoding: 'utf8' },
    );
  const before = structure();
  const out = before.stdout + before.stderr;
  if (before.status === 0 || keys.some((key) => !out.includes(key)))
    fail(`les tests de structure devaient rougir sur ${keys.join(', ')}`, out);

  // 3.
  for (const f of readdirSync(API, { recursive: true, encoding: 'utf8' }))
    if (f.endsWith('.db.test.ts'))
      edit(join(API, f), (s) =>
        s.replace(/it\.todo\(\s*('[^']* : reste dans l’org de l’en-tête'),?\s*\);/g, 'it($1, () => {});'),
      );
  const after = structure();
  if (after.status !== 0)
    fail('les tests d’isolation écrits, la structure générée devait passer', after.stdout + after.stderr);

  // 4.
  edit(join(API, 'root.ts'), (s) =>
    s
      .split('\n')
      .filter((l) => !l.includes('zzCheck'))
      .join('\n'),
  );
  const orphan = spawnSync(bin('knip'), ['--production', '--include', 'files', '--no-progress'], {
    cwd: COPY,
    encoding: 'utf8',
  });
  const router = relative(COPY, join(API, 'features/zz-check/zz-check.router.ts'));
  if (orphan.status === 0 || !orphan.stdout.includes(router))
    fail('knip --production devait signaler le routeur absent de root.ts', orphan.stdout + orphan.stderr);

  console.log('new:check : les générateurs écrivent la forme que le dépôt exige');
} catch (error) {
  console.error(error.stdout ?? '', error.stderr ?? '', error.message);
  process.exitCode = 1;
} finally {
  rmSync(COPY, { recursive: true, force: true });
}

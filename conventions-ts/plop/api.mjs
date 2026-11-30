// Les générateurs d'une API maison, posés par le `plopfile.mjs` du projet : references/api-socle.md
// § Le générateur. Chacun calcule tout avant d'écrire : une retouche qui lève (edits.mjs) ne laisse
// rien sur le disque.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  addFeatureToRoot,
  addProcedureToRegistry,
  addProcedureToRouter,
  addTodoToTest,
  isolationBlock,
  names,
  procedureNames,
} from './edits.mjs';

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const TEMPLATES = join(import.meta.dirname, 'templates');

/**
 * @param {object} plop l'objet que plop passe au plopfile.
 * @param {{ src?: string, db: string }} options src : le `src/` de l'API depuis la racine du dépôt
 *   (`packages/api/src` par défaut) ; db : le module d'où s'importe le type `Tx` d'une transaction.
 */
export function api(plop, { src: srcDir = 'packages/api/src', db } = {}) {
  if (!db) throw new Error('conventions-ts api() : `db`, le module du type `Tx`, est requis');
  const root = plop.getPlopfilePath();
  const src = (path) => join(root, srcDir, path);
  const read = (path) => readFileSync(src(path), 'utf8');
  const template = (name, data) =>
    plop.renderString(readFileSync(join(TEMPLATES, name), 'utf8'), data);

  // Les nouveaux fichiers et les retouches, écrits d'un coup une fois tout calculé, puis passés au
  // Prettier du projet s'il en a un.
  const prettier = join(root, 'node_modules/.bin/prettier');
  const commit = (files) => {
    for (const [path, text] of files) {
      mkdirSync(dirname(src(path)), { recursive: true });
      writeFileSync(src(path), text);
    }
    if (!existsSync(prettier)) return;
    try {
      execFileSync(prettier, ['--write', ...[...files.keys()].map(src)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        encoding: 'utf8',
      });
    } catch (error) {
      throw new Error(`prettier : ${error.stderr || error.message}`, { cause: error });
    }
  };
  const fresh = (path) => {
    if (existsSync(src(path))) throw new Error(`${path} existe déjà`);
    return path;
  };

  // Le `.db.test.ts` où vivent déjà les tests d'isolation de la feature ; sinon celui de la
  // ressource, sinon celui de la feature, créé au besoin.
  const testOf = (feature, resource, sens) => {
    const dir = `features/${feature}`;
    const tests = readdirSync(src(dir), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.db.test.ts'))
      .map((f) => `${dir}/${f}`);
    const withBlock = tests.find((f) =>
      read(f).split('\n').includes(isolationBlock(feature, sens)),
    );
    const own = resource ? `${dir}/${resource}/${resource}.db.test.ts` : null;
    return withBlock ?? (own && existsSync(src(own)) ? own : `${dir}/${feature}.db.test.ts`);
  };

  plop.setGenerator('feature', {
    description: 'une feature de l’API : son routeur, inscrit dans root.ts',
    // Lu par check.mjs, qui prouve les générateurs sur une copie du dépôt.
    src: srcDir,
    prompts: [
      {
        type: 'input',
        name: 'feature',
        message: 'feature (kebab-case, le nom de la feature de l’app)',
        validate: (v) => KEBAB.test(v) || 'en kebab-case',
      },
    ],
    actions: [
      ({ feature }) => {
        const router = fresh(`features/${feature}/${feature}.router.ts`);
        commit(
          new Map([
            ['root.ts', addFeatureToRoot(read('root.ts'), feature)],
            [
              router,
              template('router.ts.hbs', {
                key: names.camel(feature),
                router: `${names.camel(feature)}Router`,
              }),
            ],
          ]),
        );
        return `${router}, inscrit dans root.ts`;
      },
    ],
  });

  plop.setGenerator('procedure', {
    description:
      'une procédure : son fichier, son .data.ts, sa clé au routeur, son entrée au registre d’isolation',
    prompts: [
      {
        type: 'input',
        name: 'feature',
        message: 'feature',
        validate: (v) =>
          (KEBAB.test(v) && existsSync(src(`features/${v}/${v}.router.ts`))) ||
          `pas de features/${v}/${v}.router.ts`,
      },
      {
        type: 'input',
        name: 'resource',
        message: 'ressource (kebab-case ; « - » : à la racine de la feature)',
        validate: (v) => v === '-' || KEBAB.test(v) || 'en kebab-case, ou -',
      },
      {
        type: 'input',
        name: 'action',
        message: 'action (kebab-case : list, set-role…)',
        validate: (v) => KEBAB.test(v) || 'en kebab-case',
      },
      {
        type: 'list',
        name: 'kind',
        message: 'lecture ou écriture',
        choices: ['query', 'mutation'],
      },
    ],
    actions: [
      (answers) => {
        const resource = answers.resource === '-' ? '' : answers.resource;
        const { feature, action, kind } = answers;
        const n = procedureNames(feature, resource, action);
        const sens = kind === 'query' ? 'lecture' : 'écriture';
        const test = testOf(feature, resource, sens);
        const router = `features/${feature}/${feature}.router.ts`;
        const testSource = existsSync(src(test)) ? read(test) : template('db.test.ts.hbs', {});
        commit(
          new Map([
            [fresh(n.file), template('procedure.ts.hbs', { ...n, action, kind })],
            [fresh(n.data), template('data.ts.hbs', { ...n, db })],
            [test, addTodoToTest(testSource, { feature, sens, title: n.title })],
            [
              router,
              addProcedureToRouter(read(router), {
                feature,
                resource,
                action,
                exportName: n.exportName,
              }),
            ],
            [
              'trpc/isolation.ts',
              addProcedureToRegistry(read('trpc/isolation.ts'), { feature, ...n, test }),
            ],
          ]),
        );
        return `${n.key} : inscrite au routeur et au registre ; son test d'isolation reste à écrire (${test})`;
      },
    ],
  });
}

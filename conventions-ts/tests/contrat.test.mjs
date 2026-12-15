// Le contrat d'une API (contrat/) : chaque sorte de rupture que la comparaison voit, ce qu'elle
// laisse passer, un retrait daté ; puis `conventions-ts-contrat` lancé comme dans un projet, sur un
// dépôt git jetable.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { z } from 'zod';
import * as zm from 'zod/mini';
import { contratDe, lireContrat, ruptures } from '../contrat/contrat.mjs';

const PAQUET = path.resolve(import.meta.dirname, '..');

// Une procédure telle que le contrat la lit : son type et ses parseurs d'input.
const procedure = (type, ...inputs) => ({ _def: { type, inputs } });
const contrat = (procedures) => contratDe(procedures, z);
// Les ruptures d'une mutation `p` dont l'input passe de `avant` à `apres`.
const entre = (avant, apres, type = 'mutation') =>
  ruptures(contrat({ p: procedure(type, ...avant) }), contrat({ p: procedure(type, ...apres) }));
const champ = (schema) => [z.object({ c: schema })];

const avant = contrat({
  'team.members.list': procedure('query', z.object({ orgId: z.uuid() })),
  'team.members.setRole': procedure(
    'mutation',
    z.object({
      id: z.uuid(),
      role: z.enum(['admin', 'member']),
      note: z.string().max(200).optional(),
    }),
  ),
  'interventions.create': procedure('mutation', z.strictObject({ id: z.uuid(), titre: z.string() })),
});

describe('contrat : la comparaison', () => {
  test('un contrat inchangé, ou qui ajoute, ne rompt rien', () => {
    const apres = contrat({
      'team.members.list': procedure(
        'query',
        z.object({ orgId: z.uuid(), page: z.number().optional() }),
      ),
      'team.members.setRole': procedure(
        'mutation',
        z.object({
          id: z.uuid(),
          role: z.enum(['admin', 'member', 'viewer']),
          note: z.string().max(500).nullable().optional(),
        }),
      ),
      'interventions.create': procedure(
        'mutation',
        z.strictObject({ id: z.uuid(), titre: z.string() }),
      ),
      'team.members.remove': procedure('mutation', z.object({ id: z.uuid() })),
    });
    assert.deepEqual(ruptures(avant, avant), []);
    assert.deepEqual(ruptures(avant, apres), []);
  });

  test('une procédure retirée, un champ devenu requis, une valeur d’enum ou une borne retirées : rupture', () => {
    const apres = contrat({
      'team.members.setRole': procedure(
        'mutation',
        z.object({ id: z.uuid(), role: z.enum(['admin']), note: z.string().max(50) }),
      ),
      'interventions.create': procedure('mutation', z.strictObject({ id: z.uuid() })),
    });
    assert.deepEqual(ruptures(avant, apres), [
      "interventions.create input.titre : retiré d'un objet strict",
      'team.members.list : procédure retirée',
      'team.members.setRole input.note : devenu requis',
      'team.members.setRole input.role : valeur "member" retirée',
      'team.members.setRole input.note : maxLength resserré (200 → 50)',
    ]);
  });

  test('une query devenue mutation : rupture', () => {
    const apres = {
      ...avant,
      ...contrat({ 'team.members.list': procedure('mutation', z.object({ orgId: z.uuid() })) }),
    };
    assert.deepEqual(ruptures(avant, apres), ['team.members.list : query → mutation']);
  });

  test('un type changé, un enum ou un format apparus, une borne posée : rupture', () => {
    assert.deepEqual(entre(champ(z.string()), champ(z.number())), [
      'p input.c : type "string" → "number"',
    ]);
    assert.deepEqual(entre(champ(z.number()), champ(z.int())), [
      'p input.c : type "number" → "integer"',
    ]);
    assert.deepEqual(entre(champ(z.string()), champ(z.enum(['a']))), [
      'p input.c : valeurs restreintes (enum apparu)',
    ]);
    assert.equal(entre(champ(z.string()), champ(z.email())).length, 2);
    assert.deepEqual(entre(champ(z.string()), champ(z.string().max(10))), [
      'p input.c : maxLength resserré (undefined → 10)',
    ]);
    assert.deepEqual(entre(champ(z.number().min(0)), champ(z.number().positive())), [
      'p input.c : exclusiveMinimum resserré (0 → 0)',
    ]);
  });

  test('un élargissement ne rompt rien : nullable ajouté, enum ouvert en chaîne, int en number, borne relâchée', () => {
    assert.deepEqual(entre(champ(z.number()), champ(z.number().nullable())), []);
    assert.deepEqual(entre(champ(z.enum(['a', 'b'])), champ(z.string().max(5))), []);
    assert.deepEqual(entre(champ(z.int()), champ(z.number())), []);
    assert.deepEqual(entre(champ(z.number().positive()), champ(z.number().min(0))), []);
    assert.deepEqual(
      entre(champ(z.string().max(10).nullable()), champ(z.string().nullable())),
      [],
    );
  });

  test('sous un nullable ou une union, la comparaison descend', () => {
    assert.deepEqual(
      entre(champ(z.string().max(300).nullable()), champ(z.string().max(100).nullable())),
      ["p input.c : maxLength resserré (300 → 100) (variante 1 d'avant)"],
    );
    assert.deepEqual(entre(champ(z.string().nullable()), champ(z.string())), [
      'p input.c : type "null" → "string" (variante 2 d\'avant)',
    ]);
    const variante = (k) => z.object({ k: z.literal(k) });
    assert.deepEqual(
      entre(
        champ(z.discriminatedUnion('k', [variante('a'), variante('b')])),
        champ(z.discriminatedUnion('k', [variante('a')])),
      ),
      ['p input.c.k : valeur "b" retirée (variante 2 d\'avant)'],
    );
  });

  test('dans un tableau et un record, chaque élément est comparé', () => {
    assert.equal(entre(champ(z.array(z.string())), champ(z.array(z.uuid()))).length, 2);
    assert.deepEqual(entre(champ(z.array(z.string()).max(5)), champ(z.array(z.string()).max(3))), [
      'p input.c : maxItems resserré (5 → 3)',
    ]);
    assert.deepEqual(
      entre(champ(z.record(z.string(), z.number())), champ(z.record(z.string(), z.int()))),
      ['p input.c{} : type "number" → "integer"'],
    );
  });

  // Une app installée qui envoie un champ que le serveur ne lit plus : un `z.object` l'ignore, un
  // `z.strictObject` la refuse en 400.
  test('un objet devenu strict : rupture ; strict dès avant, rien', () => {
    assert.deepEqual(entre([z.object({ a: z.string() })], [z.strictObject({ a: z.string() })]), [
      'p input : champs inconnus refusés (objet devenu strict)',
    ]);
    assert.deepEqual(
      entre(champ(z.object({ a: z.string() })), champ(z.strictObject({ a: z.string() }))),
      ['p input.c : champs inconnus refusés (objet devenu strict)'],
    );
    assert.deepEqual(
      entre([z.strictObject({ a: z.string() })], [z.strictObject({ a: z.string() })]),
      [],
    );
  });

  test('un input posé ou rendu obligatoire là où l’app n’envoyait rien : rupture', () => {
    assert.deepEqual(entre([], [z.object({ page: z.number().optional() })], 'query'), [
      'p : input devenu obligatoire',
    ]);
    assert.deepEqual(entre([], [z.object({ page: z.number() }).optional()], 'query'), []);
    assert.deepEqual(
      entre([z.object({ a: z.string() })], [z.object({ a: z.string() }), z.object({})]),
      ['p : input ajouté, compatibilité non prouvée'],
    );
  });

  test('un mot-clé inconnu changé rompt, faute de preuve', () => {
    const avantInconnu = { p: { type: 'mutation', sansInput: false, inputs: [{ type: 'object' }] } };
    const apresInconnu = {
      p: { type: 'mutation', sansInput: false, inputs: [{ type: 'object', minProperties: 1 }] },
    };
    assert.deepEqual(ruptures(avantInconnu, apresInconnu), [
      'p input : minProperties changé, compatibilité non prouvée',
    ]);
  });

  test('un retrait ne vaut que pour son tag en prod, sans couvrir une procédure au nom voisin', () => {
    const apres = contrat({
      'team.members.setRole': procedure(
        'mutation',
        z.object({
          id: z.uuid(),
          role: z.enum(['admin', 'member']),
          note: z.string().max(200).optional(),
        }),
      ),
      'interventions.create': procedure(
        'mutation',
        z.strictObject({ id: z.uuid(), titre: z.string() }),
      ),
    });
    const retrait = { depuis: 'api-v1.2.0', retrait: 'team.members.list' };
    assert.deepEqual(ruptures(avant, apres, [retrait], 'api-v1.2.0'), []);
    assert.deepEqual(ruptures(avant, apres, [retrait], 'api-v1.3.0'), [
      'team.members.list : procédure retirée',
    ]);
    assert.deepEqual(
      ruptures(avant, apres, [{ depuis: 'api-v1.2.0', retrait: 'team.members.lis' }], 'api-v1.2.0'),
      ['team.members.list : procédure retirée'],
    );
  });

  test('un input zod/mini se lit comme un input zod ; un input hors de Zod lève', () => {
    const mini = (roles) => ({ p: procedure('mutation', zm.object({ role: zm.enum(roles) })) });
    assert.deepEqual(ruptures(contrat(mini(['a', 'b'])), contrat(mini(['a']))), [
      'p input.role : valeur "b" retirée',
    ]);
    assert.throws(() => contrat({ p: procedure('mutation', (x) => x) }), /p : input hors de Zod/);
  });

  test('un contrat lu d’un fichier : sa forme vérifiée', () => {
    assert.deepEqual(lireContrat(JSON.stringify(avant)), avant);
    assert.equal(lireContrat('{"p": {"type": "query", "inputs": []}}'), null);
    assert.equal(lireContrat('{"p": {"type": 1, "sansInput": true, "inputs": []}}'), null);
    assert.equal(lireContrat('{"p": {"type": "query", "sansInput": true, "inputs": [1]}}'), null);
    assert.equal(lireContrat('pas du JSON'), null);
  });
});

// Le routeur d'une API minimale, `src/root.ts`, dont `set` prend `role` dans `roles`.
const routeur = (roles) => `import { initTRPC } from '@trpc/server';
import { z } from 'zod';

const t = initTRPC.create();
export const appRouter = t.router({
  team: t.router({
    set: t.procedure.input(z.object({ role: z.enum(${JSON.stringify(roles)}) })).mutation(() => null),
  }),
});
`;

test('contrat : le bin écrit, vérifie et compare, retrait daté compris', { timeout: 60_000 }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'contrat-'));
  try {
    // Le paquet de l'API dans un sous-dossier : les chemins se lisent depuis lui, pas la racine.
    const api = path.join(dir, 'packages/api');
    mkdirSync(path.join(api, 'src'), { recursive: true });
    mkdirSync(path.join(api, 'node_modules'));
    for (const nom of readdirSync(path.join(PAQUET, 'node_modules')))
      symlinkSync(path.join(PAQUET, 'node_modules', nom), path.join(api, 'node_modules', nom));
    writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n');
    writeFileSync(path.join(api, 'package.json'), '{ "type": "module" }\n');
    const git = (...args) =>
      execFileSync(
        'git',
        ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
        { cwd: dir, stdio: 'ignore' },
      );
    const bin = (...args) =>
      spawnSync(process.execPath, [path.join(PAQUET, 'contrat/cli.mjs'), ...args], {
        cwd: api,
        encoding: 'utf8',
      });
    const ok = (r, code = 0) => assert.equal(r.status, code, r.stdout + r.stderr);

    writeFileSync(path.join(api, 'src/root.ts'), routeur(['admin', 'member']));
    ok(bin('ecrire'));
    ok(bin('verifier'));
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'v1');
    git('tag', 'api-v1');

    // Le vert : un contrat qui ajoute une valeur accepte tout ce qu'envoyait l'app.
    writeFileSync(path.join(api, 'src/root.ts'), routeur(['admin', 'member', 'viewer']));
    ok(bin('verifier'), 1);
    ok(bin('ecrire'));
    git('commit', '-q', '-am', 'viewer');
    ok(bin('compatible', 'api-v1', 'HEAD'));

    // Le rouge : une valeur retirée.
    writeFileSync(path.join(api, 'src/root.ts'), routeur(['admin', 'viewer']));
    ok(bin('ecrire'));
    git('commit', '-q', '-am', 'sans member');
    const rouge = bin('compatible', 'api-v1', 'HEAD');
    ok(rouge, 1);
    assert.match(rouge.stdout, /team\.set input\.role : valeur "member" retirée/);

    // Le retrait daté : accepté contre son tag, pas contre un autre.
    writeFileSync(
      path.join(api, 'contrat-retraits.json'),
      JSON.stringify([{ depuis: 'api-v1', retrait: 'team.set input.role', raison: 'test' }]),
    );
    git('add', '-A');
    git('commit', '-q', '-m', 'retrait');
    ok(bin('compatible', 'api-v1', 'HEAD'));
    ok(bin('compatible', 'api-v1', 'HEAD', 'api-v0'), 1);

    ok(bin('compatible', 'inconnu', 'HEAD'), 2);
    ok(bin(), 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

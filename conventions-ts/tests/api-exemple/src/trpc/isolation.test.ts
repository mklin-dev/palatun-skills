import { existsSync, readFileSync } from 'node:fs';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { appRouter } from '../root.ts';
import { ISOLATION, type IsolationCase } from './isolation.ts';

// Le registre des tests d'isolation (references/api-socle.md § Tests de structure), tenu sans
// base : chaque procédure du routeur y a son entrée, qui cite un test sur base qui tourne.
const procedures = Object.keys(appRouter._def.procedures);
const registry: Record<string, IsolationCase> = ISOLATION;

// Les titres des `it` d'un test, lus sur l'arbre de syntaxe sans l'exécuter, à la racine ou dans
// un `describe` : ni `it.todo`, ni `it.skip`, ni un `it` sans fonction ne prouvent.
function titlesIn(source: string): Set<string> {
  const titles = new Set<string>();
  const walk = (statements: ts.NodeArray<ts.Statement>): void => {
    for (const statement of statements) {
      if (!ts.isExpressionStatement(statement)) continue;
      const call = statement.expression;
      if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) continue;
      const [title, body] = call.arguments;
      if (!body || !(ts.isArrowFunction(body) || ts.isFunctionExpression(body))) continue;
      if (call.expression.text === 'it' && title && ts.isStringLiteralLike(title))
        titles.add(title.text);
      if (call.expression.text === 'describe' && ts.isBlock(body.body)) walk(body.body.statements);
    }
  };
  walk(ts.createSourceFile('test.ts', source, ts.ScriptTarget.Latest).statements);
  return titles;
}

function titlesOf(file: string): Set<string> | null {
  // Le registre cite ses tests depuis `src/`, un dossier au-dessus de celui-ci.
  const url = new URL(`../${file}`, import.meta.url);
  if (!existsSync(url)) return null;
  return titlesIn(readFileSync(url, 'utf8'));
}

describe('le registre des tests d’isolation (isolation.ts)', () => {
  it('déclare chaque procédure du routeur, et elles seules', () => {
    const paths = new Set(procedures);
    const fautes = [
      ...procedures
        .filter((path) => !Object.hasOwn(registry, path))
        .map((path) => `${path} : sans entrée au registre`),
      ...Object.keys(registry)
        .filter((path) => !paths.has(path))
        .map((path) => `${path} : au registre, absente du routeur`),
    ];
    expect(fautes).toEqual([]);
  });

  it('cite des tests sur base qui existent', () => {
    const fautes = Object.entries(registry).flatMap(([path, entry]) => {
      if (!('test' in entry)) return [];
      const [file, title, ...rest] = entry.test.split(' › ');
      if (!file || !title || rest.length > 0) return [`${path} : « fichier › titre » attendu`];
      if (!file.endsWith('.db.test.ts')) return [`${path} : ${file} n’est pas un test sur base`];
      const titles = titlesOf(file);
      if (!titles) return [`${path} : ${file} introuvable sous src/`];
      return titles.has(title) ? [] : [`${path} : aucun it « ${title} » dans ${file}`];
    });
    expect(fautes).toEqual([]);
  });
});

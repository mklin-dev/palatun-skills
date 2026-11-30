import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { appRouter } from './root.ts';

// Les tests de structure (references/api-socle.md § Tests de structure), réduits à l'arbre et à
// l'isolation par feature.
const flat: Record<string, unknown> = appRouter._def.procedures;

// Les features, lues sur le disque : une feature neuve entre dans le test sans liste à tenir.
const FEATURES = readdirSync(new URL('./features/', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const camel = (kebab: string) => kebab.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

// Un fichier d'action : un nom nu (`set-role.ts`), hors de `lib/`.
function actionFiles(feature: string): string[] {
  const dir = new URL(`./features/${feature}/`, import.meta.url);
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /^[a-z0-9-]+\.ts$/.test(file.split('/').at(-1) ?? ''))
    .filter((file) => !file.split('/').includes('lib'))
    .map((file) => `${feature}/${file}`);
}

// `team/members/set-role.ts` → `team.members.setRole`, exporté sous `teamMembersSetRole`.
const pathOf = (file: string) => file.replace(/\.ts$/, '').split('/').map(camel).join('.');
function exportOf(path: string): string {
  const [first = '', ...rest] = path.split('.');
  return first + rest.map(capitalized).join('');
}

describe('appRouter', () => {
  it('ne porte que des clés de features rangées sous features/', () => {
    const keys = new Set(FEATURES.map(camel));
    const horsFeature = Object.keys(flat).filter((path) => !keys.has(path.split('.')[0] ?? ''));
    expect(horsFeature).toEqual([]);
  });

  it.each(FEATURES)('range chaque procédure de %s dans le fichier de sa clé', async (feature) => {
    const fautes: string[] = [];
    const paths = new Set<string>();
    for (const file of actionFiles(feature)) {
      const path = pathOf(file);
      paths.add(path);
      const url = new URL(`./features/${file}`, import.meta.url);
      const exported: Record<string, unknown> = await import(url.href);
      const names = Object.keys(exported);
      if (names.length !== 1 || names[0] !== exportOf(path)) {
        fautes.push(`${file} : un seul export, \`${exportOf(path)}\` (reçu : ${names.join(', ')})`);
      } else if (exported[exportOf(path)] !== flat[path]) {
        fautes.push(`${file} : pas la procédure \`${path}\` du routeur`);
      }
    }
    const prefix = `${camel(feature)}.`;
    for (const path of Object.keys(flat).filter((key) => key.startsWith(prefix))) {
      if (!paths.has(path)) fautes.push(`${path} : aucun fichier ne la porte`);
    }
    expect(fautes).toEqual([]);
  });
});

// Chaque feature a ses deux blocs, `describe('<clé>, isolation en lecture')` et `… en écriture`,
// dans un de ses `*.db.test.ts`, sauf un bloc sans objet, avec sa raison.
const ISOLATION = ['lecture', 'écriture'] as const;
const SANS_ISOLATION: Readonly<Record<string, readonly (typeof ISOLATION)[number][]>> = {
  // L'exemple n'écrit rien dans l'équipe.
  team: ['écriture'],
};

function dbTests(feature: string): string {
  const dir = new URL(`./features/${feature}/`, import.meta.url);
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.db.test.ts'))
    .map((file) => readFileSync(new URL(file, dir), 'utf8'))
    .join('\n');
}

describe('appRouter, isolation par feature', () => {
  it.each(FEATURES)('%s prouve son isolation en lecture et en écriture', (feature) => {
    const key = camel(feature);
    const source = dbTests(feature);
    const manquants = ISOLATION.filter((sens) => !SANS_ISOLATION[key]?.includes(sens))
      .map((sens) => `${key}, isolation en ${sens}`)
      .filter((titre) => !source.includes(`describe('${titre}'`));
    expect(manquants).toEqual([]);
  });
});

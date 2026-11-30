// Les retouches des fichiers existants, en fonctions pures (texte en entrée, texte en sortie) :
// `api.mjs` les appelle, `check.mjs` les prouve sur une copie du dépôt. Chacune lève si
// le fichier n'a plus la forme attendue : le générateur s'arrête plutôt que d'écrire de travers.

const camel = (kebab) => kebab.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascal = (kebab) => camel(kebab).replace(/^./, (c) => c.toUpperCase());

export const names = { camel, pascal };

// `team`, `members`, `set-role` → la clé (`team.members.setRole`), l'export
// (`teamMembersSetRole`), son fichier et son `.data.ts` sous `src/`. Son test : le plopfile le
// choisit sur le disque (là où vivent déjà ceux de la feature).
export function procedureNames(feature, resource, action) {
  const parts = [feature, resource, action].filter(Boolean);
  const dir = resource ? `features/${feature}/${resource}` : `features/${feature}`;
  return {
    key: parts.map(camel).join('.'),
    exportName: camel(feature) + parts.slice(1).map(pascal).join(''),
    file: `${dir}/${action}.ts`,
    // Son `.data.ts`, à elle (comme `team/members/invite.data.ts`) ; le SQL que plusieurs actions
    // partagent remonte dans celui de la ressource (conventions-ts, profils/api.md § Squelette).
    data: `${dir}/${action}.data.ts`,
    dataFn: camel(action) + pascal(resource || feature),
    title: `${parts.map(camel).join('.')} : reste dans l’org de l’en-tête`,
    // Du fichier de la procédure à `src/` : `trpc/trpc.ts` s'importe de là.
    toSrc: resource ? '../../../' : '../../',
  };
}

// Le titre du bloc d'isolation d'une feature, que `root.test.ts` exige dans ses `.db.test.ts`.
export const isolationBlock = (feature, sens) =>
  `describe('${camel(feature)}, isolation en ${sens}', () => {`;

function insertSorted(lines, line, match) {
  const at = lines.findIndex((l) => match.test(l) && l > line);
  const last = lines.findLastIndex((l) => match.test(l));
  if (last === -1) throw new Error(`aucune ligne ne correspond à ${match}`);
  lines.splice(at === -1 || at > last ? last + 1 : at, 0, line);
}

// `root.ts` : l'import et la clé de la feature, à leur place alphabétique.
export function addFeatureToRoot(source, feature) {
  const router = `${camel(feature)}Router`;
  const lines = source.split('\n');
  const from = `./features/${feature}/${feature}.router.ts`;
  if (lines.some((l) => l.includes(from)))
    throw new Error(`la feature ${feature} est déjà dans root.ts`);
  const line = `import { ${router} } from '${from}';`;
  const key = `  ${camel(feature)}: ${router},`;
  const FEATURE_IMPORT = /^import \{ \w+Router \} from '\.\/features\//;
  if (lines.some((l) => FEATURE_IMPORT.test(l))) {
    insertSorted(lines, line, FEATURE_IMPORT);
    insertSorted(lines, key, /^ {2}\w+: \w+Router,$/);
    return lines.join('\n');
  }
  // La première feature : son import avant le premier dont le chemin la suit, sa clé dans
  // `createTRPCRouter({})`.
  const importedFrom = (l) => /^import .* from '([^']+)';$/.exec(l)?.[1];
  const imports = lines.flatMap((l, i) => (importedFrom(l) ? [i] : []));
  const after = imports.find((i) => importedFrom(lines[i]) > from);
  lines.splice(after ?? (imports.at(-1) ?? -1) + 1, 0, line);
  const text = lines.join('\n');
  if (!text.includes('createTRPCRouter({})'))
    throw new Error('root.ts sans feature : `createTRPCRouter({})` attendu');
  return text.replace('createTRPCRouter({})', `createTRPCRouter({\n${key}\n})`);
}

// Le routeur de la feature : l'import de la procédure, et sa clé, sous sa ressource s'il y en a
// une (créée au besoin, en dernier).
export function addProcedureToRouter(source, { feature, resource, action, exportName }) {
  const END = '} satisfies TRPCRouterRecord;';
  const text = source.replace(/= \{\} satisfies TRPCRouterRecord;/, `= {\n${END}`);
  if (!text.includes(`\n${END}`))
    throw new Error(`le routeur de ${feature} n'a pas la forme attendue`);
  const from = resource ? `./${resource}/${action}.ts` : `./${action}.ts`;
  const lines = text.split('\n');
  const line = `import { ${exportName} } from '${from}';`;
  const VALUE_IMPORT = /^import \{ \w+ \} from '\.\//;
  if (lines.some((l) => VALUE_IMPORT.test(l))) insertSorted(lines, line, VALUE_IMPORT);
  else {
    const typeImport = lines.findIndex((l) => l.startsWith('import type { TRPCRouterRecord }'));
    if (typeImport === -1)
      throw new Error(`le routeur de ${feature} n'importe pas TRPCRouterRecord`);
    lines.splice(typeImport + 1, 0, '', line);
  }
  const key = `${camel(action)}: ${exportName},`;
  const end = lines.indexOf(END);
  if (!resource) {
    lines.splice(end, 0, `  ${key}`);
    return lines.join('\n');
  }
  const open = lines.indexOf(`  ${camel(resource)}: {`);
  if (open === -1) {
    lines.splice(end, 0, `  ${camel(resource)}: {`, `    ${key}`, '  },');
    return lines.join('\n');
  }
  const close = lines.indexOf('  },', open);
  lines.splice(close, 0, `    ${key}`);
  return lines.join('\n');
}

// Le registre d'isolation : l'entrée de la procédure à la fin de la dernière section de sa
// feature (`// ── interventions : écritures` compte pour interventions), ou dans une section neuve
// à sa place alphabétique. Elle cite un test encore `it.todo` : le registre reste rouge tant que le
// vrai test d'isolation n'est pas écrit.
export function addProcedureToRegistry(source, { feature, key, test, title }) {
  const entry = `  '${key}': {\n    test: '${test} › ${title}',\n  },`;
  const lines = source.split('\n');
  const end = lines.findIndex((l) => l.startsWith('} satisfies Record<string, IsolationCase>;'));
  if (end === -1) throw new Error('le registre d’isolation n’a pas la forme attendue');
  const sections = lines
    .map((l, i) => ({ name: /^ {2}\/\/ ── (\w+)\b/.exec(l)?.[1], i }))
    .filter((s) => s.name);
  const name = camel(feature);
  const own = sections.findLastIndex((s) => s.name === name);
  const next = own === -1 ? sections.find((s) => s.name > name) : sections[own + 1];
  if (next && lines[next.i - 1] !== '')
    throw new Error(`le registre d’isolation : pas de ligne vide avant ${lines[next.i]}`);
  if (own !== -1) lines.splice(next ? next.i - 1 : end, 0, entry);
  else if (next) lines.splice(next.i, 0, `  // ── ${name}`, entry, '');
  else lines.splice(end, 0, '', `  // ── ${name}`, entry);
  return lines.join('\n');
}

// Le test sur base : un `it.todo` au titre que cite le registre, dans le bloc d'isolation de la
// feature (lecture pour une query, écriture pour une mutation), créé en fin de fichier au besoin.
export function addTodoToTest(source, { feature, sens, title }) {
  const block = isolationBlock(feature, sens);
  const todo = `  it.todo('${title}');`;
  const lines = source.split('\n');
  const at = lines.indexOf(block);
  if (at !== -1) {
    lines.splice(at + 1, 0, todo);
    return lines.join('\n');
  }
  if (!/^import \{[^}]*\bdescribe\b[^}]*\} from 'vitest';$/m.test(source))
    throw new Error(
      'le test n’importe pas describe de vitest : l’ajouter à son import, puis relancer',
    );
  return `${source.trimEnd()}\n\n${block}\n${todo}\n});\n`;
}

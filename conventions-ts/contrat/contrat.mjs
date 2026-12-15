// Le contrat d'une API tRPC vu des apps installées : chaque procédure, son type, si elle accepte un
// appel sans input, et ses inputs en JSON Schema. `contrat.json` le garde, écrit et vérifié par
// `conventions-ts-contrat` (`cli.mjs`), qui compare aussi celui d'une release de l'API à celui en
// prod. Une app installée ne se met pas à jour avec l'API : ce qu'elle envoie doit rester accepté
// (profils/api.md § Procédures). Zod est celui du projet, passé par l'appelant : ses schémas en
// sont des instances.

/**
 * @typedef {{ type: string, sansInput: boolean, inputs: Record<string, unknown>[] }} Procedure
 * @typedef {Record<string, Procedure>} Contrat
 * @typedef {{ depuis: string, retrait: string }} Retrait
 */

const estSchema = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Un contrat lu d'un fichier (un ancien tag) : `null` si sa forme n'est pas celle de `contratDe`.
 * @param {string} texte
 * @returns {Contrat | null}
 */
export function lireContrat(texte) {
  let valeur;
  try {
    valeur = JSON.parse(texte);
  } catch {
    // JSON.parse : un fichier illisible vaut une forme inconnue.
    return null;
  }
  if (!estSchema(valeur)) return null;
  /** @type {Contrat} */
  const contrat = {};
  for (const [path, p] of Object.entries(valeur)) {
    if (
      !estSchema(p) ||
      typeof p.type !== 'string' ||
      typeof p.sansInput !== 'boolean' ||
      !Array.isArray(p.inputs) ||
      !p.inputs.every(estSchema)
    ) {
      return null;
    }
    contrat[path] = { type: p.type, sansInput: p.sansInput, inputs: p.inputs };
  }
  return contrat;
}

// Ce que lit le contrat d'une procédure tRPC : son type et ses parseurs d'input (un par `.input()`).
// Une procédure tRPC est une fonction (appelable par `createCaller`), qui porte son `_def`.
const estLisible = (value) =>
  (typeof value === 'function' || (typeof value === 'object' && value !== null)) &&
  '_def' in value &&
  typeof value._def === 'object' &&
  value._def !== null &&
  'type' in value._def &&
  typeof value._def.type === 'string' &&
  'inputs' in value._def &&
  Array.isArray(value._def.inputs);

/**
 * La table à plat du routeur (`appRouter._def.procedures` : une entrée par procédure), lue entrée
 * par entrée.
 * @param {object} procedures
 * @param {{ core: { $ZodType: Function }, safeParse: Function, toJSONSchema: Function }} z le `z`
 *   de Zod du projet
 * @returns {Contrat}
 */
export function contratDe(procedures, z) {
  /** @type {Contrat} */
  const contrat = {};
  // Ordre des code points, pas de la locale : le même fichier sur tout poste.
  const entrees = Object.entries(procedures).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [path, procedure] of entrees) {
    if (!estLisible(procedure)) continue;
    const inputs = procedure._def.inputs;
    // `$ZodType` : zod et zod/mini ; un parseur hors de Zod ne se lit pas, il ne passe pas pour
    // un input qui accepte tout.
    for (const input of inputs) {
      if (!(input instanceof z.core.$ZodType)) throw new Error(`${path} : input hors de Zod`);
    }
    contrat[path] = {
      type: procedure._def.type,
      // Un `.optional()` sur l'input ne laisse aucune trace dans le JSON Schema : l'appel sans
      // input se lit au parseur.
      sansInput: inputs.every((input) => z.safeParse(input, undefined).success),
      // `io: 'input'` : ce que l'app envoie, avant les `transform` ; un type sans JSON Schema
      // (`Date` de superjson) devient `{}`, accepté tel quel.
      inputs: inputs.map((input) =>
        z.toJSONSchema(input, { io: 'input', unrepresentable: 'any' }),
      ),
    };
  }
  return contrat;
}

const champ = (schema, key) => {
  const value = schema[key];
  return estSchema(value) ? value : undefined;
};
const liste = (schema, key) => {
  const value = schema[key];
  return Array.isArray(value) ? value : [];
};
const nombre = (schema, key) => {
  const value = schema[key];
  return typeof value === 'number' ? value : undefined;
};
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Les mots-clés que la comparaison sait lire ; tout autre, changé dans le schéma d'après, est une
// rupture « non prouvée » : la garde ferme ce qu'elle ne comprend pas (un faux positif se lève par
// un retrait, un faux négatif casse les apps installées).
const LUS = new Set([
  '$schema',
  'description',
  'title',
  'default',
  'examples',
  'type',
  'enum',
  'const',
  'anyOf',
  'oneOf',
  'properties',
  'required',
  'additionalProperties',
  'propertyNames',
  'items',
  'minItems',
  'maxItems',
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
]);

// Un schéma en variantes : `anyOf` / `oneOf` dépliés, un `type` multiple (`["string", "null"]`,
// ce que zod émet pour un `.nullable()` simple) en une variante par type.
function variantes(schema) {
  const union = [...liste(schema, 'anyOf'), ...liste(schema, 'oneOf')].filter(estSchema);
  if (union.length > 0) return union.flatMap(variantes);
  const type = schema.type;
  if (Array.isArray(type) && type.length > 1) return type.map((t) => ({ ...schema, type: t }));
  return [schema];
}

const typesDe = (schema) => {
  const type = schema.type;
  if (typeof type === 'string') return [type];
  if (Array.isArray(type)) return type.filter((t) => typeof t === 'string');
  return null;
};

// Un motif que JavaScript ne compile pas ne se vérifie pas : refusé.
function accepteMotif(pattern, valeur) {
  try {
    return new RegExp(pattern).test(valeur);
  } catch {
    // Motif hors de la syntaxe JS : la valeur ne se prouve pas acceptée.
    return false;
  }
}

// Une valeur (d'un `enum` ou d'un `const` d'avant) acceptée par le schéma d'après ? `null` : oui ;
// sinon la raison. Un `format` sans `pattern` ne se vérifie pas : refusé.
function refusDeValeur(valeur, apres) {
  const types = typesDe(apres);
  const typeDe =
    valeur === null
      ? 'null'
      : Array.isArray(valeur)
        ? 'array'
        : Number.isInteger(valeur)
          ? 'integer'
          : typeof valeur;
  if (types && !types.includes(typeDe) && !(typeDe === 'integer' && types.includes('number'))) {
    return `valeur ${JSON.stringify(valeur)} hors du type ${JSON.stringify(apres.type)}`;
  }
  const enumApres = liste(apres, 'enum');
  if (enumApres.length > 0 && !enumApres.some((v) => egal(v, valeur))) {
    return `valeur ${JSON.stringify(valeur)} retirée`;
  }
  if ('const' in apres && !egal(apres.const, valeur)) {
    return `valeur ${JSON.stringify(valeur)} retirée`;
  }
  if (typeof valeur === 'string') {
    const max = nombre(apres, 'maxLength');
    const min = nombre(apres, 'minLength');
    if (max !== undefined && valeur.length > max)
      return `valeur ${JSON.stringify(valeur)} > maxLength ${max}`;
    if (min !== undefined && valeur.length < min)
      return `valeur ${JSON.stringify(valeur)} < minLength ${min}`;
    const pattern = apres.pattern;
    if (typeof pattern === 'string' && !accepteMotif(pattern, valeur)) {
      return `valeur ${JSON.stringify(valeur)} hors du pattern`;
    }
    if (apres.format !== undefined && pattern === undefined) {
      return `valeur ${JSON.stringify(valeur)} : format ${JSON.stringify(apres.format)} non vérifiable`;
    }
  }
  if (typeof valeur === 'number') {
    const max = nombre(apres, 'maximum');
    const min = nombre(apres, 'minimum');
    const maxExclu = nombre(apres, 'exclusiveMaximum');
    const minExclu = nombre(apres, 'exclusiveMinimum');
    if (
      (max !== undefined && valeur > max) ||
      (min !== undefined && valeur < min) ||
      (maxExclu !== undefined && valeur >= maxExclu) ||
      (minExclu !== undefined && valeur <= minExclu)
    ) {
      return `valeur ${valeur} hors des bornes`;
    }
  }
  return null;
}

// La borne haute d'avant tient-elle sous celle d'après ? (`maximum` inclus, `exclusiveMaximum`
// exclu ; même raisonnement, inversé, pour la borne basse.)
function borneResserree(avant, apres, sens) {
  const [inclus, exclu] =
    sens === 'max' ? ['maximum', 'exclusiveMaximum'] : ['minimum', 'exclusiveMinimum'];
  const plusStrict = (a, b) => (sens === 'max' ? a < b : a > b);
  const aInclus = nombre(avant, inclus);
  const aExclu = nombre(avant, exclu);
  for (const [cle, b] of [
    [inclus, nombre(apres, inclus)],
    [exclu, nombre(apres, exclu)],
  ]) {
    if (b === undefined) continue;
    // Une borne d'après inclusive b tient si avant ne dépasse pas b ; exclusive, si avant reste
    // strictement en deçà (une borne exclusive d'avant égale à b suffit).
    const tient =
      cle === inclus
        ? (aInclus !== undefined && !plusStrict(b, aInclus)) ||
          (aExclu !== undefined && !plusStrict(b, aExclu))
        : (aInclus !== undefined && plusStrict(aInclus, b)) ||
          (aExclu !== undefined && !plusStrict(b, aExclu));
    if (!tient) return `${cle} resserré (${String(aInclus ?? aExclu)} → ${b})`;
  }
  return null;
}

// Ce qu'un input accepté par `avant` et refusé par `apres` : la liste des raisons, vide si tout
// ce qu'acceptait `avant` passe encore. Conservateur : ce qui ne se prouve pas compatible rompt.
function rupturesDuSchema(avant, apres, ou) {
  if (egal(avant, apres)) return [];
  const vApres = variantes(apres);
  const vAvant = variantes(avant);
  if (vAvant.length > 1 || vApres.length > 1) {
    // Chaque variante d'avant doit tenir dans une variante d'après ; à défaut, la raison donnée
    // est celle de la variante d'après la plus proche.
    return vAvant.flatMap((a, i) => {
      const essais = vApres.map((b) => rupturesDuSchema(a, b, ou));
      if (essais.some((e) => e.length === 0)) return [];
      const proche = essais.reduce((x, y) => (y.length < x.length ? y : x));
      const variante = vAvant.length > 1 ? ` (variante ${i + 1} d'avant)` : '';
      return proche.map((raison) => `${raison}${variante}`);
    });
  }
  const ruptures = [];

  // Un schéma d'après vide accepte tout.
  if (
    Object.keys(apres).every((cle) =>
      ['$schema', 'description', 'title', 'default', 'examples'].includes(cle),
    )
  ) {
    return [];
  }

  // Une liste de valeurs d'avant : chacune doit passer le schéma d'après, rien d'autre à comparer.
  const valeursAvant = 'const' in avant ? [avant.const] : liste(avant, 'enum');
  if (valeursAvant.length > 0) {
    for (const valeur of valeursAvant) {
      const refus = refusDeValeur(valeur, apres);
      if (refus) ruptures.push(`${ou} : ${refus}`);
    }
    return ruptures;
  }

  for (const cle of Object.keys(apres)) {
    if (!LUS.has(cle) && !egal(avant[cle], apres[cle])) {
      ruptures.push(`${ou} : ${cle} changé, compatibilité non prouvée`);
    }
  }

  const tAvant = typesDe(avant);
  const tApres = typesDe(apres);
  if (tApres) {
    const couvert = (t) => tApres.includes(t) || (t === 'integer' && tApres.includes('number'));
    if (!tAvant || !tAvant.every(couvert)) {
      ruptures.push(`${ou} : type ${JSON.stringify(avant.type)} → ${JSON.stringify(apres.type)}`);
      return ruptures;
    }
  }
  if ('enum' in apres || 'const' in apres) {
    ruptures.push(`${ou} : valeurs restreintes (${'enum' in apres ? 'enum' : 'const'} apparu)`);
  }

  // Longueurs et nombre d'éléments : une borne d'après doit couvrir celle d'avant.
  for (const borne of ['maxLength', 'maxItems']) {
    const a = nombre(avant, borne);
    const b = nombre(apres, borne);
    if (b !== undefined && (a === undefined || b < a))
      ruptures.push(`${ou} : ${borne} resserré (${String(a)} → ${b})`);
  }
  for (const borne of ['minLength', 'minItems']) {
    const a = nombre(avant, borne);
    const b = nombre(apres, borne);
    if (b !== undefined && (a === undefined || b > a))
      ruptures.push(`${ou} : ${borne} resserré (${String(a)} → ${b})`);
  }
  for (const sens of ['max', 'min']) {
    const resserre = borneResserree(avant, apres, sens);
    if (resserre) ruptures.push(`${ou} : ${resserre}`);
  }
  for (const cle of ['pattern', 'format']) {
    if (apres[cle] !== undefined && !egal(avant[cle], apres[cle])) {
      ruptures.push(`${ou} : ${cle} ${JSON.stringify(avant[cle])} → ${JSON.stringify(apres[cle])}`);
    }
  }

  // Objets : rien de requis en plus ; chaque champ d'avant encore accepté.
  const requisAvant = new Set(liste(avant, 'required'));
  for (const requis of liste(apres, 'required')) {
    if (typeof requis === 'string' && !requisAvant.has(requis))
      ruptures.push(`${ou}.${requis} : devenu requis`);
  }
  const proprietesApres = champ(apres, 'properties') ?? {};
  const autresApres = apres.additionalProperties;
  for (const [nom, schemaAvant] of Object.entries(champ(avant, 'properties') ?? {})) {
    if (!estSchema(schemaAvant)) continue;
    const schemaApres = proprietesApres[nom];
    if (estSchema(schemaApres)) {
      ruptures.push(...rupturesDuSchema(schemaAvant, schemaApres, `${ou}.${nom}`));
    } else if (autresApres === false) {
      // Retiré : un `z.object` ignore le champ en trop, un `z.strictObject` le refuse.
      ruptures.push(`${ou}.${nom} : retiré d'un objet strict`);
    } else if (estSchema(autresApres)) {
      ruptures.push(...rupturesDuSchema(schemaAvant, autresApres, `${ou}.${nom}`));
    }
  }
  // Records : la valeur et la clé d'avant, encore acceptées.
  const autresAvant = avant.additionalProperties;
  if (estSchema(autresApres)) {
    if (estSchema(autresAvant))
      ruptures.push(...rupturesDuSchema(autresAvant, autresApres, `${ou}{}`));
    else if (autresAvant !== false) ruptures.push(`${ou}{} : valeurs restreintes`);
  } else if (autresApres === false && autresAvant !== false && avant.type === 'object') {
    // Un champ en trop, qu'une app installée envoie encore : ignoré avant, refusé en 400 après.
    ruptures.push(
      'properties' in avant
        ? `${ou} : champs inconnus refusés (objet devenu strict)`
        : `${ou}{} : clés libres refusées`,
    );
  }
  const clesApres = champ(apres, 'propertyNames');
  if (clesApres) {
    const clesAvant = champ(avant, 'propertyNames');
    if (!clesAvant) ruptures.push(`${ou}{} : clés restreintes`);
    else ruptures.push(...rupturesDuSchema(clesAvant, clesApres, `${ou}{clé}`));
  }

  // Tableaux : chaque élément d'avant encore accepté.
  const itemsApres = champ(apres, 'items');
  if (itemsApres) {
    const itemsAvant = champ(avant, 'items');
    if (itemsAvant) ruptures.push(...rupturesDuSchema(itemsAvant, itemsApres, `${ou}[]`));
    else ruptures.push(`${ou}[] : éléments restreints`);
  }
  return ruptures;
}

/**
 * Les ruptures du contrat `apres` pour une app construite contre `avant` (le tag `base`), hors des
 * retraits de `base`. Un retrait voulu : une rupture que la version minimale de l'app couvre déjà
 * (relevée au-dessus de la dernière qui s'en servait) ; `depuis` : le tag en prod qu'il concerne,
 * le contrôle suivant, comparé au tag d'après, ne le lit plus.
 * @param {Contrat} avant
 * @param {Contrat} apres
 * @param {readonly Retrait[]} [retraits]
 * @param {string} [base]
 * @returns {string[]}
 */
export function ruptures(avant, apres, retraits = [], base = '') {
  const trouvees = [];
  for (const [path, procedure] of Object.entries(avant)) {
    const suivante = apres[path];
    if (!suivante) {
      trouvees.push(`${path} : procédure retirée`);
      continue;
    }
    if (suivante.type !== procedure.type)
      trouvees.push(`${path} : ${procedure.type} → ${suivante.type}`);
    if (procedure.sansInput && !suivante.sansInput)
      trouvees.push(`${path} : input devenu obligatoire`);
    procedure.inputs.forEach((input, i) => {
      const nouveau = suivante.inputs[i];
      if (nouveau) trouvees.push(...rupturesDuSchema(input, nouveau, `${path} input`));
    });
    // Un `.input()` de plus là où il y en avait : l'objet envoyé n'a jamais été lu par lui. Sans
    // input avant, l'app n'envoie rien : `sansInput` en juge.
    if (procedure.inputs.length > 0 && suivante.inputs.length > procedure.inputs.length) {
      trouvees.push(`${path} : input ajouté, compatibilité non prouvée`);
    }
  }
  // `team.members.list` couvre `team.members.list input.x`, jamais `team.members.listAll`.
  const couvre = (rupture, retrait) =>
    [' ', '.', '[', '{'].some((suite) => rupture.startsWith(retrait + suite));
  const actifs = retraits.filter((r) => r.depuis === base).map((r) => r.retrait);
  return trouvees.filter((rupture) => !actifs.some((retrait) => couvre(rupture, retrait)));
}

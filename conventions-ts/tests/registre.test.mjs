// Le registre et le lint tenus ensemble (SKILL.md § Le registre) : chaque verrou d'un genre connu,
// chaque `lint` qui cite une règle que le preset pose pour son profil, chaque bloc qui pose une
// règle cité par une ligne, chaque message qui renvoie à sa ligne, chaque fichier sous son plafond.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { comportement, conventions } from '../eslint.mjs';

const PAQUET = path.resolve(import.meta.dirname, '..');
/** Les types d'une app, un profil chacun ; `lib` n'a que le socle. */
const TYPES = ['api', 'expo', 'next'];
const GENRES = ['lint', 'tsc', 'test', 'hook', 'relecture'];
const KIO = 1024;
const PLAFONDS = { socle: 8 * KIO, profil: 10 * KIO };

/**
 * Les blocs dont la ligne arrive avec le registre de leur profil (api, expo, next) : la liste ne
 * fait que se vider, un bloc cité en sort.
 */
const A_ECRIRE = new Set();

/** Les fichiers du registre : le socle, puis un fichier par profil, nommé par son `type`. */
function fichiers() {
  const profils = path.join(PAQUET, 'profils');
  const dedans = existsSync(profils) ? readdirSync(profils).filter((f) => f.endsWith('.md')) : [];
  return [
    { nom: 'socle.md', profil: 'socle' },
    ...dedans.map((f) => ({ nom: `profils/${f}`, profil: path.basename(f, '.md') })),
  ];
}

/** Les lignes d'un tableau `| Règle | Pourquoi | Verrou |` : la règle, son verrou, sa section. */
function lignes(nom) {
  const texte = readFileSync(path.join(PAQUET, nom), 'utf8').split('\n');
  const vues = [];
  let dedans = false;
  let section = '';
  for (const [i, l] of texte.entries()) {
    if (l.startsWith('## ')) section = l.slice(3).trim();
    if (/^\|\s*Règle\s*\|\s*Pourquoi\s*\|\s*Verrou\s*\|\s*$/.test(l)) {
      dedans = true;
      continue;
    }
    if (!l.startsWith('|')) dedans = false;
    if (!dedans || /^\|[\s|:-]+\|$/.test(l)) continue;
    const cellules = l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());
    assert.equal(cellules.length, 3, `${nom}:${i + 1} : trois cellules attendues`);
    vues.push({ ou: `${nom}:${i + 1}`, regle: cellules[0], verrou: cellules[2], section });
  }
  return vues;
}

/**
 * Ce qu'un verrou `lint` cite, chaque identifiant entre accents graves : une règle, ou le bloc qui
 * la pose quand deux blocs posent la même (`check-file/filename-naming-convention`).
 */
const citees = (verrou) =>
  /^lint\b/.test(verrou) ? [...verrou.matchAll(/`([^`]+)`/g)].map((m) => m[1]) : [];

/** Les blocs que pose le preset pour `type`, `comportement()` compris en `api`. */
function blocs(type) {
  const dir = mkdtempSync(path.join(tmpdir(), 'registre-'));
  for (const d of ['src/features/a', 'src/app', 'src/lib', 'src/components', 'src/trpc']) {
    mkdirSync(path.join(dir, d), { recursive: true });
  }
  return [...conventions({ dir, type }), ...(type === 'api' ? comportement({ dir }) : [])];
}

const active = (v) => !['off', 0].includes(Array.isArray(v) ? v[0] : v);
const actives = (b) =>
  Object.entries(b.rules ?? {})
    .filter(([, v]) => active(v))
    .map(([r]) => r);

const PAR_TYPE = Object.fromEntries(TYPES.map((t) => [t, blocs(t)]));
/** Les règles actives et les blocs qui en posent, d'un profil ; le socle : ceux des trois. */
function posees(profil) {
  const de = (t) =>
    new Set(PAR_TYPE[t].flatMap((b) => (actives(b).length ? [b.name, ...actives(b)] : [])));
  if (profil !== 'socle') return de(profil);
  const [premier, ...autres] = TYPES.map(de);
  return new Set([...premier].filter((r) => autres.every((s) => s.has(r))));
}

test('registre : TYPES suit les types qu’accepte conventions()', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'registre-'));
  mkdirSync(path.join(dir, 'src'));
  // Le message d'un type inconnu liste les types acceptés : un type neuf s'ajoute à TYPES.
  assert.throws(
    () => conventions({ dir, type: 'inconnu' }),
    (e) => {
      const acceptes = e.message.match(/\(([^)]*)\)/)[1].split(/, | ou /);
      assert.deepEqual(acceptes.sort(), [...TYPES, 'lib'].sort());
      return true;
    },
  );
});

test('registre : chaque ligne a un verrou d’un genre connu', () => {
  const vues = fichiers().flatMap(({ nom }) => lignes(nom));
  assert.ok(vues.length >= 20, `le socle compte au moins 20 lignes : ${vues.length} lues`);
  const inconnus = vues.filter((l) => !GENRES.includes(l.verrou.split(/[\s(]/)[0]));
  assert.deepEqual(
    inconnus.map((l) => `${l.ou} ${l.verrou}`),
    [],
    `un verrou commence par ${GENRES.join(', ')}`,
  );
});

test('registre : chaque lint cite une règle active que le preset pose pour son profil', () => {
  const fautes = fichiers().flatMap(({ nom, profil }) => {
    const permises = posees(profil);
    return lignes(nom).flatMap((l) => {
      const regles = citees(l.verrou);
      if (/^lint\b/.test(l.verrou) && !regles.length) return [`${l.ou} : lint sans règle`];
      return regles.filter((r) => !permises.has(r)).map((r) => `${l.ou} : ${r}`);
    });
  });
  assert.deepEqual(fautes, [], 'une règle ou un bloc cité que le preset ne pose pas (eslint.mjs)');
});

test('registre : chaque bloc qui pose une règle est cité par une ligne', () => {
  const cite = new Set(fichiers().flatMap(({ nom }) => lignes(nom).flatMap((l) => citees(l.verrou))));
  const tous = new Map();
  const poseurs = new Map();
  for (const b of Object.values(PAR_TYPE).flat()) {
    for (const r of actives(b)) {
      tous.set(b.name, new Set([...(tous.get(b.name) ?? []), r]));
      poseurs.set(r, new Set([...(poseurs.get(r) ?? []), b.name]));
    }
  }
  // Une règle que deux blocs posent ne cite aucun des deux : la ligne nomme alors son bloc.
  const estCite = (nom) =>
    cite.has(nom) || [...tous.get(nom)].some((r) => cite.has(r) && poseurs.get(r).size === 1);
  const sansLigne = [...tous.keys()].filter((nom) => !A_ECRIRE.has(nom) && !estCite(nom));
  assert.deepEqual(sansLigne, [], 'un bloc du preset sans ligne au registre');
  const deja = [...A_ECRIRE].filter((nom) => tous.has(nom) && estCite(nom));
  assert.deepEqual(deja, [], 'cité au registre : à retirer de A_ECRIRE');
  const inconnus = [...A_ECRIRE].filter((nom) => !tous.has(nom));
  assert.deepEqual(inconnus, [], 'A_ECRIRE nomme un bloc que le preset ne pose plus');
});

test('registre : chaque fichier sous son plafond', () => {
  const dessus = fichiers()
    .map(({ nom, profil }) => ({ nom, taille: statSync(path.join(PAQUET, nom)).size, profil }))
    .filter(({ taille, profil }) => taille > PLAFONDS[profil === 'socle' ? 'socle' : 'profil'])
    .map(({ nom, taille }) => `${nom} : ${taille} octets`);
  assert.deepEqual(dessus, [], `plafonds : socle ${PLAFONDS.socle}, profil ${PLAFONDS.profil}`);
});

/** Le renvoi qui clôt un message : `(@palatun/conventions-ts/<fichier> § <section>)`. */
const RENVOI = '(@palatun/conventions-ts/';

/** Les messages qu'écrit le paquet dans les options d'une règle (`message`, `errorMessage`). */
function messages(valeur) {
  if (Array.isArray(valeur)) return valeur.flatMap(messages);
  if (!valeur || typeof valeur !== 'object') return [];
  return Object.entries(valeur).flatMap(([cle, v]) =>
    ['message', 'errorMessage', 'note'].includes(cle) && typeof v === 'string' ? [v] : messages(v),
  );
}

// Les messages que le paquet écrit ; une règle native garde le sien, sans renvoi.
test('registre : chaque message écrit par le paquet renvoie à la ligne de sa règle', () => {
  const fautes = [];
  for (const type of [...TYPES, 'lib']) {
    for (const b of type === 'lib' ? blocs('lib') : PAR_TYPE[type]) {
      // La note d'un plugin (`settings.shadcn.note`) s'ajoute à chacun de ses messages.
      const ecrits = [
        ...Object.entries(b.rules ?? {})
          .filter(([, v]) => active(v) && Array.isArray(v))
          .flatMap(([regle, v]) => messages(v.slice(1)).map((m) => [regle, m])),
        ...messages(b.settings ?? {}).map((m) => [b.name, m]),
      ];
      for (const [regle, m] of ecrits) {
        const debut = m.lastIndexOf(RENVOI);
        const renvoi = debut >= 0 && m.endsWith(')') ? m.slice(debut + RENVOI.length, -1).split(' § ') : [];
        if (renvoi.length !== 2) {
          fautes.push(`${type} ${b.name} : sans renvoi en fin de message : ${m}`);
          continue;
        }
        const [fichier, section] = renvoi;
        const cite = existsSync(path.join(PAQUET, fichier)) &&
          lignes(fichier).some(
            (l) => l.section === section && citees(l.verrou).some((c) => [b.name, regle].includes(c)),
          );
        if (!cite) fautes.push(`${type} ${b.name} : ${fichier} § ${section} sans ligne qui cite ${regle}`);
      }
    }
  }
  assert.deepEqual(fautes, [], 'un message renvoie à la section dont une ligne cite sa règle ou son bloc');
});

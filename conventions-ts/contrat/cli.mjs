#!/usr/bin/env node
// `conventions-ts-contrat` (setup.md § Le contrat d'une API) : le contrat des inputs de l'API,
// `contrat.json`, ce que les apps installées envoient (`contrat.mjs`). Lancé du dossier du paquet
// de l'API, qui porte `src/root.ts` (son `appRouter`, profils/api.md § Squelette), `contrat.json`
// et `contrat-retraits.json`.
//   conventions-ts-contrat ecrire       `pnpm contrat` : le régénère depuis le routeur.
//   conventions-ts-contrat verifier     dans `verif` : le fichier commité est celui du routeur ;
//                                       1 sinon.
//   conventions-ts-contrat compatible <tag> <ref> [nom]
//     Le contrat à <ref> accepte-t-il ce qu'une app construite contre celui de <tag> (l'API en
//     prod) envoie ? <tag> : un tag ou son commit, alors nommé par [nom] (les retraits se lisent
//     par nom de tag). 0 : oui ; 1 : des ruptures, listées ; 2 : usage, révision inconnue ou
//     contrat illisible ; <tag> sans contrat (d'avant lui) : 0, dit. Lancé par la CI de la
//     release, avant la mise en ligne. Une rupture voulue : une ligne de `contrat-retraits.json`,
//     `{ "depuis": "<tag en prod>", "retrait": "<début de la rupture, avant « : »>", "raison": "…" }`.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { contratDe, lireContrat, ruptures } from './contrat.mjs';

const FICHIER = 'contrat.json';
const RETRAITS = 'contrat-retraits.json';
const ROUTEUR = 'src/root.ts';
const USAGE = 'Usage : conventions-ts-contrat ecrire | verifier | compatible <tag> <ref> [nom]';

function sortir(message, code) {
  console.error(message);
  process.exit(code);
}

// Le routeur chargé seulement pour l'écrire ou le vérifier : `compatible` ne lit que git. Zod est
// celui du paquet de l'API, celui de ses schémas.
async function genere() {
  const { appRouter } = await import(pathToFileURL(join(process.cwd(), ROUTEUR)).href);
  const { z } = createRequire(join(process.cwd(), 'package.json'))('zod');
  return `${JSON.stringify(contratDe(appRouter._def.procedures, z), null, 2)}\n`;
}

const existe = (rev) => {
  try {
    execFileSync('git', ['cat-file', '-e', `${rev}^{commit}`], { stdio: 'ignore' });
    return true;
  } catch {
    // Révision inconnue : le code 2 de l'appelant, jamais « pas de contrat ».
    return false;
  }
};

// Le fichier, à côté du dossier courant, à un commit qui existe, ou `null` s'il n'y est pas ; toute
// autre erreur de git remonte (sortie 2). `LC_ALL=C` : le message d'absence se lit en anglais.
function lire(rev, path) {
  try {
    return execFileSync('git', ['show', `${rev}:./${path}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, LC_ALL: 'C' },
    });
  } catch (error) {
    if (/does not exist in|exists on disk, but not in/.test(String(error.stderr))) return null;
    throw error;
  }
}

function contrat(rev) {
  const texte = lire(rev, FICHIER);
  if (texte === null) return null;
  return lireContrat(texte) ?? sortir(`${FICHIER} illisible à ${rev}.`, 2);
}

function retraits(rev) {
  const texte = lire(rev, RETRAITS);
  if (texte === null) return [];
  const valeur = JSON.parse(texte);
  if (!Array.isArray(valeur)) sortir(`${RETRAITS} : un tableau attendu.`, 2);
  return valeur.map((ligne) => {
    if (
      typeof ligne === 'object' &&
      ligne !== null &&
      typeof ligne.depuis === 'string' &&
      typeof ligne.retrait === 'string'
    ) {
      return { depuis: ligne.depuis, retrait: ligne.retrait };
    }
    return sortir(`${RETRAITS} : chaque ligne porte « depuis » et « retrait ».`, 2);
  });
}

async function main() {
  const [commande, base, ref, nom] = process.argv.slice(2);
  if (commande === 'ecrire') {
    writeFileSync(FICHIER, await genere());
    console.log(`✓ ${FICHIER} régénéré.`);
  } else if (commande === 'verifier') {
    if (readFileSync(FICHIER, 'utf8') !== (await genere())) {
      sortir(
        `✗ ${FICHIER} n'est plus celui du routeur : pnpm contrat, puis le commiter avec le code.`,
        1,
      );
    }
    console.log(`✓ ${FICHIER} à jour.`);
  } else if (commande === 'compatible' && base && ref) {
    for (const rev of [base, ref]) if (!existe(rev)) sortir(`Révision inconnue : ${rev}.`, 2);
    const apres = contrat(ref) ?? sortir(`${FICHIER} absent à ${ref}.`, 2);
    const avant = contrat(base);
    if (avant === null) {
      console.log(`  Pas de contrat à ${nom ?? base} : rien à comparer.`);
      return;
    }
    const trouvees = ruptures(avant, apres, retraits(ref), nom ?? base);
    for (const rupture of trouvees) console.log(`  ${rupture}`);
    if (trouvees.length > 0) process.exit(1);
  } else {
    sortir(USAGE, 2);
  }
}

// Une erreur imprévue (git, JSON) sort en 2 : jamais lue comme une rupture ni comme un vert.
main().catch((error) => {
  console.error(error);
  process.exit(2);
});

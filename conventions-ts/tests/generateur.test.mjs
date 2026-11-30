// Le générateur d'API (plop/) prouvé sur l'API d'exemple (tests/api-exemple) : `new:check` y
// tourne comme dans un projet, sur une copie qui a pour dépendances celles du paquet, et le paquet
// lui-même, dans un dépôt git qui porte le lien `.agents/skills/conventions-ts` (setup.md § La doc
// du projet). Joué par le workflow de publication du miroir, comme les verrous.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const PAQUET = path.resolve(import.meta.dirname, '..');
const NOM = '@palatun/conventions-ts';

test('générateur : new:check passe sur l’API d’exemple', { timeout: 600_000 }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'api-exemple-'));
  try {
    cpSync(path.join(import.meta.dirname, 'api-exemple'), dir, { recursive: true });
    const modules = path.join(dir, 'node_modules');
    mkdirSync(path.join(modules, path.dirname(NOM)), { recursive: true });
    for (const nom of readdirSync(path.join(PAQUET, 'node_modules')))
      symlinkSync(path.join(PAQUET, 'node_modules', nom), path.join(modules, nom));
    symlinkSync(PAQUET, path.join(modules, NOM));
    mkdirSync(path.join(dir, '.agents/skills'), { recursive: true });
    symlinkSync(`../../node_modules/${NOM}`, path.join(dir, '.agents/skills/conventions-ts'));
    writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n');
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['add', '-A'], { cwd: dir });

    const r = spawnSync(process.execPath, [path.join(PAQUET, 'plop/check.mjs')], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /la forme que le dépôt exige/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

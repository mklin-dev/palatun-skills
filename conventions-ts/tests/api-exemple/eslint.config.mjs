// Le lint d'une API sans preset (references/api-socle.md § Le lint).
import { defineConfig } from 'eslint/config';
import importPlugin from 'eslint-plugin-import';
import tseslint from 'typescript-eslint';

import { comportement, conventions } from '@palatun/conventions-ts/eslint';

const dir = import.meta.dirname;

export default defineConfig(
  { ignores: ['*.mjs'] },
  tseslint.configs.recommended,
  importPlugin.flatConfigs.typescript,
  { settings: { 'import/resolver': { typescript: { project: `${dir}/tsconfig.json` } } } },
  ...conventions({ dir, type: 'api' }),
  ...comportement({ dir }),
);

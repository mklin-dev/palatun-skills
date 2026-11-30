// Les retouches du générateur d'API (plop/edits.mjs), là où l'API d'exemple ne passe pas.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addFeatureToRoot } from '../plop/edits.mjs';

test('edits : la première feature entre dans un root.ts vide', () => {
  const vide = [
    "import { createTRPCRouter } from './trpc/trpc.ts';",
    '',
    'export const appRouter = createTRPCRouter({});',
    '',
  ].join('\n');
  assert.equal(
    addFeatureToRoot(vide, 'billing'),
    [
      "import { billingRouter } from './features/billing/billing.router.ts';",
      "import { createTRPCRouter } from './trpc/trpc.ts';",
      '',
      'export const appRouter = createTRPCRouter({',
      '  billing: billingRouter,',
      '});',
      '',
    ].join('\n'),
  );
});

// Le socle tRPC de l'exemple (references/api-socle.md § Le socle tRPC), réduit aux bases.
import { initTRPC, TRPCError } from '@trpc/server';

import type { Tx } from '#db';

export { TRPCError };

export type Actor = { readonly userId: string; readonly orgId: string };

const t = initTRPC.context<{ db: Tx; userId: string | null; orgId: string | null }>().create();

export const createTRPCRouter = t.router;

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx: { db: ctx.db, userId: ctx.userId } });
});

export const orgProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!ctx.orgId) throw new TRPCError({ code: 'FORBIDDEN' });
  const actor: Actor = { userId: ctx.userId, orgId: ctx.orgId };
  return next({ ctx: { db: ctx.db, actor } });
});

import { teamRouter } from './features/team/team.router.ts';
import { createTRPCRouter } from './trpc/trpc.ts';

// Une clé par feature, du même nom que la feature de l'app.
export const appRouter = createTRPCRouter({
  team: teamRouter,
});

export type AppRouter = typeof appRouter;

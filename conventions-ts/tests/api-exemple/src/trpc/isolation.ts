// Le registre des tests d'isolation (references/api-socle.md § Tests de structure) : chaque
// procédure de `appRouter`, par son chemin, cite le test sur base qui prouve qu'elle reste dans
// l'org de l'en-tête (`<fichier sous src/> › <titre du it>`), ou, hors `orgProcedure` seulement,
// la raison de son exemption.
export type IsolationCase = { test: string } | { exempt: string };

export const ISOLATION = {
  // ── team
  'team.members.list': {
    test: 'features/team/members/members.db.test.ts › team.members.list : rend les membres de l’org de l’en-tête, jamais ceux d’une autre',
  },
} satisfies Record<string, IsolationCase>;

import { orgProcedure } from '../../../trpc/trpc.ts';
import { listMembers } from './list.data.ts';

// team.members.list : les membres de l'org de l'en-tête.
export const teamMembersList = orgProcedure.query(({ ctx }) => listMembers(ctx.db, ctx.actor));

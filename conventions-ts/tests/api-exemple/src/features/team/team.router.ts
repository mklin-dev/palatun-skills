// team : les membres de l'org.
import type { TRPCRouterRecord } from '@trpc/server';

import { teamMembersList } from './members/list.ts';

export const teamRouter = {
  members: {
    list: teamMembersList,
  },
} satisfies TRPCRouterRecord;

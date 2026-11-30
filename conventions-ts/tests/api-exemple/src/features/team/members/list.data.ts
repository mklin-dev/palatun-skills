import type { Tx } from '#db';

import type { Actor } from '../../../trpc/trpc.ts';

// team.members.list : les membres de l'org de `actor`, et d'elle seule.
export const listMembers = (tx: Tx, actor: Actor) => tx.members(actor.orgId);

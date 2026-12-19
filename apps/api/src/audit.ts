import type { Tx } from './db/client.ts';
import { auditLogs } from './db/schema.ts';
import type { Member } from './session.ts';

export const audit = (tx: Tx, member: Member, restaurantId: string, action: string, details: Record<string, unknown> = {}) =>
  tx.insert(auditLogs).values({ restaurantId, staffId: member.id, action, details });

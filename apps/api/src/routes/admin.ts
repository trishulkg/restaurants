import type { StaffMember } from '@trishul/shared';
import { staffLoginBody } from '@trishul/shared/server';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { hashPassword, hashToken, newSessionToken, verifyPassword } from '../crypto.ts';
import { withTenant, type Db } from '../db/client.ts';
import { staff, staffSessions } from '../db/schema.ts';
import type { Env } from '../env.ts';
import { ApiError, clearSessionCookie, parse, setSessionCookie, STAFF_COOKIE } from '../http.ts';
import { requireStaff } from '../session.ts';

const SESSION_HOURS = 16; // one long shift

interface Deps { env: Env; db: Db; loginRateLimit: object }

export const adminRoutes = ({ env, db, loginRateLimit }: Deps) => async (app: FastifyInstance) => {
  // Checked when the email is unknown, so response time does not reveal who has an account.
  const decoyHash = await hashPassword(newSessionToken());

  app.post('/auth/login', { config: loginRateLimit }, async (request, reply): Promise<StaffMember> => {
    const { email, password } = parse(staffLoginBody, request.body);
    const restaurantId = request.restaurant.id;
    const [member] = await withTenant(db, restaurantId, (tx) => tx.select().from(staff).where(and(eq(staff.email, email), eq(staff.active, true))));
    const matches = await verifyPassword(password, member?.passwordHash ?? decoyHash);
    if (!member || !matches) throw new ApiError(401, 'invalid_login');

    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
    await withTenant(db, restaurantId, (tx) => tx.insert(staffSessions).values({ tokenHash: hashToken(token), restaurantId, staffId: member.id, expiresAt }));
    setSessionCookie(reply, env, STAFF_COOKIE, token, expiresAt);
    return { name: member.name, email: member.email, role: member.role };
  });

  app.get('/me', async (request): Promise<StaffMember> => {
    const { id: _id, ...member } = await requireStaff(db, request);
    return member;
  });

  app.post('/auth/logout', async (request, reply) => {
    const token = request.cookies[STAFF_COOKIE];
    if (token) {
      await withTenant(db, request.restaurant.id, (tx) => tx.delete(staffSessions).where(eq(staffSessions.tokenHash, hashToken(token))));
    }
    clearSessionCookie(reply, env, STAFF_COOKIE);
    return reply.status(204).send();
  });
};

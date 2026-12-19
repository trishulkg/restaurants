import { can, type Permission } from '@trishul/shared';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { hashToken } from './crypto.ts';
import { withTenant, type Db } from './db/client.ts';
import { customers, customerSessions, staff, staffSessions } from './db/schema.ts';
import { ApiError, GUEST_COOKIE, STAFF_COOKIE } from './http.ts';

export async function findCustomer(db: Db, request: FastifyRequest) {
  const token = request.cookies[GUEST_COOKIE];
  if (!token) return null;
  const [row] = await withTenant(db, request.restaurant.id, (tx) => tx
    .select({ customer: customers })
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(and(eq(customerSessions.tokenHash, hashToken(token)), gt(customerSessions.expiresAt, new Date()))));
  return row?.customer ?? null;
}

export async function requireCustomer(db: Db, request: FastifyRequest) {
  const customer = await findCustomer(db, request);
  if (!customer) throw new ApiError(401, 'not_logged_in');
  return customer;
}

/** The logged-in staff member, if their role allows this. */
export async function requireStaff(db: Db, request: FastifyRequest, permission?: Permission) {
  const token = request.cookies[STAFF_COOKIE];
  const [member] = !token ? [] : await withTenant(db, request.restaurant.id, (tx) => tx
    .select({ id: staff.id, name: staff.name, email: staff.email, role: staff.role })
    .from(staffSessions)
    .innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(and(eq(staffSessions.tokenHash, hashToken(token)), gt(staffSessions.expiresAt, new Date()), eq(staff.active, true))));
  if (!member) throw new ApiError(401, 'not_logged_in');
  if (permission && !can(member.role, permission)) throw new ApiError(403, 'forbidden');
  return member;
}
export type Member = Awaited<ReturnType<typeof requireStaff>>;

import type { Customer, OtpRequested } from '@trishul/shared';
import { formatPhone, normalizePhone, otpRequestBody, otpVerifyBody } from '@trishul/shared/server';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { hashToken, newSessionToken } from '../crypto.ts';
import { withTenant, type Db } from '../db/client.ts';
import { customers, customerSessions } from '../db/schema.ts';
import type { Env } from '../env.ts';
import { ApiError, clearSessionCookie, GUEST_COOKIE, parse, setSessionCookie } from '../http.ts';
import { checkChallenge, createChallenge, type SendOtp } from '../otp.ts';
import { requireCustomer } from '../session.ts';

const SESSION_DAYS = 30;

interface Deps { env: Env; db: Db; sendOtp: SendOtp; loginRateLimit: object }

export const guestRoutes = ({ env, db, sendOtp, loginRateLimit }: Deps) => async (app: FastifyInstance) => {
  const phoneFrom = (request: FastifyRequest, input: string) => {
    const phone = normalizePhone(input, request.restaurant.country);
    if (!phone) throw new ApiError(400, 'invalid_phone');
    return phone;
  };

  app.post('/auth/otp', { config: loginRateLimit }, async (request): Promise<OtpRequested> => {
    const phone = phoneFrom(request, parse(otpRequestBody, request.body).phone);
    const { id } = request.restaurant;
    const code = await withTenant(db, id, (tx) => createChallenge(tx, env, id, phone));
    if (!code) throw new ApiError(429, 'too_many_requests');
    await sendOtp(phone, code);
    return { phone: formatPhone(phone), demo: env.OTP_MODE === 'demo' };
  });

  app.post('/auth/verify', { config: loginRateLimit }, async (request, reply): Promise<Customer> => {
    const body = parse(otpVerifyBody, request.body);
    const phone = phoneFrom(request, body.phone);
    const restaurantId = request.restaurant.id;
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

    const result = await withTenant(db, restaurantId, async (tx) => {
      const check = await checkChallenge(tx, env, phone, body.code);
      if (check !== 'ok') return check;
      const [customer] = await tx
        .insert(customers)
        .values({ restaurantId, phone, locale: body.locale })
        .onConflictDoUpdate({ target: [customers.restaurantId, customers.phone], set: { locale: body.locale } })
        .returning();
      await tx.insert(customerSessions).values({ tokenHash: hashToken(token), restaurantId, customerId: customer!.id, expiresAt });
      return customer!;
    });
    if (typeof result === 'string') throw new ApiError(400, result);

    setSessionCookie(reply, env, GUEST_COOKIE, token, expiresAt);
    return { phone: formatPhone(result.phone), name: result.name };
  });

  app.get('/me', async (request): Promise<Customer> => {
    const { phone, name } = await requireCustomer(db, request);
    return { phone: formatPhone(phone), name };
  });

  app.post('/auth/logout', async (request, reply) => {
    const token = request.cookies[GUEST_COOKIE];
    if (token) {
      await withTenant(db, request.restaurant.id, (tx) => tx.delete(customerSessions).where(eq(customerSessions.tokenHash, hashToken(token))));
    }
    clearSessionCookie(reply, env, GUEST_COOKIE);
    return reply.status(204).send();
  });
};

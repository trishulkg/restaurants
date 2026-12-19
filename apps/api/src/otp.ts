import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { hashOtp, randomOtp, safeEqual } from './crypto.ts';
import type { Tx } from './db/client.ts';
import { otpChallenges } from './db/schema.ts';
import type { Env } from './env.ts';

const DEMO_CODE = '123456';
const VALID_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_WINDOW = 5;

export type SendOtp = (phone: string, code: string) => Promise<void>;

/** Picks how codes reach guests. An SMS provider plugs in here. */
export function otpSender(env: Env): SendOtp {
  if (env.OTP_MODE === 'demo') return async () => {};
  throw new Error('OTP_MODE=sms needs an SMS provider, and none is connected yet.');
}

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);

/** Stores a new code for the phone and returns it, or null if too many were requested. */
export async function createChallenge(tx: Tx, env: Env, restaurantId: string, phone: string): Promise<string | null> {
  // Serialises requests for one phone, so parallel calls cannot slip past the limit.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${restaurantId}:${phone}`}, 0))`);
  const [recent] = await tx
    .select({ n: count() })
    .from(otpChallenges)
    .where(and(eq(otpChallenges.phone, phone), gt(otpChallenges.createdAt, minutesFromNow(-VALID_MINUTES))));
  if ((recent?.n ?? 0) >= MAX_CODES_PER_WINDOW) return null;

  const code = env.OTP_MODE === 'demo' ? DEMO_CODE : randomOtp();
  await tx.insert(otpChallenges).values({
    restaurantId, phone, codeHash: hashOtp(env.OTP_SECRET, phone, code), expiresAt: minutesFromNow(VALID_MINUTES),
  });
  return code;
}

/**
 * Checks a code against the newest challenge and uses it up on success. Returns
 * rather than throws on failure, so the attempt count is committed.
 */
export async function checkChallenge(tx: Tx, env: Env, phone: string, code: string): Promise<'ok' | 'invalid_code' | 'code_expired'> {
  const [challenge] = await tx
    .select()
    .from(otpChallenges)
    .where(and(eq(otpChallenges.phone, phone), isNull(otpChallenges.consumedAt)))
    .orderBy(desc(otpChallenges.createdAt))
    .limit(1)
    .for('update');
  if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= MAX_ATTEMPTS) return 'code_expired';

  const ok = safeEqual(challenge.codeHash, hashOtp(env.OTP_SECRET, phone, code));
  await tx
    .update(otpChallenges)
    .set(ok ? { consumedAt: new Date() } : { attempts: challenge.attempts + 1 })
    .where(eq(otpChallenges.id, challenge.id));
  return ok ? 'ok' : 'invalid_code';
}

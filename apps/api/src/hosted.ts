import { createHmac } from 'node:crypto';
import { loadEnv } from './env.ts';

/**
 * Settings for the temporary hosted demo. The host provides one DATABASE_URL, for
 * the database owner. Everything else is derived from it, so nothing more has to
 * be typed in. A real launch sets its own secrets instead.
 */
export function hostedConfig(source: NodeJS.ProcessEnv = process.env) {
  const pooled = source.DATABASE_URL;
  if (!pooled) throw new Error('DATABASE_URL is missing. Connect a Postgres database to this project, then deploy again.');
  const secret = (purpose: string) => createHmac('sha256', new URL(pooled).password).update(purpose).digest('hex');
  // The owner can bypass row-level security, so the API logs in as its own restricted role.
  const appUrl = new URL(pooled);
  appUrl.username = 'app_user';
  appUrl.password = `A1-${secret('database')}`;
  return {
    adminUrl: source.DATABASE_URL_UNPOOLED || pooled,
    env: loadEnv({ DATABASE_URL: appUrl.href, OTP_MODE: 'demo', PAYMENT_MODE: 'demo', OTP_SECRET: secret('otp'), COOKIE_SECURE: 'true' }),
  };
}

import { z } from 'zod';

const flag = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z.object({
  DATABASE_URL: z.url(),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(3000),
  // No defaults: running with a shared login code, or without HTTPS-only
  // cookies, has to be a deliberate choice in every environment.
  OTP_MODE: z.enum(['demo', 'sms']),
  // demo: guests press "pay" and no money moves. off: guests pay at the counter only.
  PAYMENT_MODE: z.enum(['demo', 'off']),
  OTP_SECRET: z.string().min(32),
  COOKIE_SECURE: flag,
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}

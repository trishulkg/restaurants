import { buildApp } from './app.ts';
import { connect } from './db/client.ts';
import { loadEnv } from './env.ts';

const env = loadEnv();
const { db, pool } = connect(env.DATABASE_URL);
const app = await buildApp({ env, db, logger: true, serveBuiltApps: process.argv.includes('--with-apps') });
if (env.OTP_MODE === 'demo') app.log.warn('OTP_MODE=demo: every phone number can log in with the same code. Use test data only.');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await pool.end();
  });
}
await app.listen({ host: env.HOST, port: env.PORT });

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as runMigrations } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const migrationsFolder = fileURLToPath(new URL('../../migrations', import.meta.url));

/** Applies migrations as the owner, then creates the restricted role the API logs in with. */
export async function migrate(adminUrl: string, appUrl: string) {
  const { username, password } = new URL(appUrl);
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await runMigrations(drizzle(client), { migrationsFolder });

    const role = client.escapeIdentifier(decodeURIComponent(username));
    const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [decodeURIComponent(username)]);
    // Also when it exists, so a changed password takes effect.
    await client.query(`${rowCount ? 'alter' : 'create'} role ${role} login password ${client.escapeLiteral(decodeURIComponent(password))}`);
    await client.query(`
      grant usage on schema public to ${role};
      grant select, insert, update, delete on all tables in schema public to ${role};
      revoke insert, update, delete on domains from ${role};
      revoke insert, delete on restaurants from ${role};
      revoke update, delete on audit_logs, order_events, payments, refunds from ${role};
    `);
  } finally {
    await client.end();
  }
}

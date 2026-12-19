// Runs a private Postgres for development, with data in .data/. Nothing is installed system-wide.
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { port, username, password, pathname } = new URL(process.env.DATABASE_ADMIN_URL!);
const databaseDir = fileURLToPath(new URL('../../../.data/postgres', import.meta.url));
const server = new EmbeddedPostgres({
  databaseDir, port: Number(port), user: username, password, persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
  onLog: () => {},
});

const fresh = !existsSync(databaseDir);
if (fresh) await server.initialise();
await server.start();
if (fresh) await server.createDatabase(pathname.slice(1));
console.log(`Postgres is running on port ${port}. Press Ctrl+C to stop.`);

const stop = async () => { await server.stop(); process.exit(0); };
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

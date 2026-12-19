import { migrate } from '../src/db/migrate.ts';

await migrate(process.env.DATABASE_ADMIN_URL!, process.env.DATABASE_URL!);
console.log('Database is up to date.');

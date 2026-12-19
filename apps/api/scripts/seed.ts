// Fills the local development database with two demo restaurants.
import { connect } from '../src/db/client.ts';
import { seedDemo } from './demo.ts';

const url = process.env.DATABASE_ADMIN_URL!;
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('The demo data has a published password, so it is only for a local database.');
}
const { db, pool } = connect(url);
await seedDemo(db, 'demo-password');
await pool.end();

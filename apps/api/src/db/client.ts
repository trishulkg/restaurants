import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export function connect(url: string) {
  const pool = new pg.Pool({ connectionString: url });
  // An idle connection dropping must not crash the process; the pool replaces it.
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));
  const db = drizzle(pool, { schema, casing: 'snake_case' });
  return { db, pool };
}

export type Db = ReturnType<typeof connect>['db'];
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Runs `fn` in a transaction that can only see one restaurant's rows. */
export function withTenant<T>(db: Db, restaurantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.restaurant_id', ${restaurantId}, true)`);
    return fn(tx);
  });
}
